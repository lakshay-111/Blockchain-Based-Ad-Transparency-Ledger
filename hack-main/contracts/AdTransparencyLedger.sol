// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title AdTransparencyLedger
 * @notice Immutable on-chain ledger for Google Ads campaign lifecycle events.
 *         Provides hash chaining, Merkle proof validation, EIP-712 signature
 *         verification, and gas-optimized batch operations.
 * @dev Deployed on Ethereum Sepolia testnet.
 */
contract AdTransparencyLedger {
    // ─── Type Declarations ──────────────────────────────────────

    /// @notice Packed event type enum for gas-efficient storage
    enum EventType {
        BUDGET_SET,
        STATUS_UPDATE,
        DELIVERY,
        PAUSE,
        RESUME,
        CUSTOM
    }

    /// @notice Campaign metadata
    struct Campaign {
        string campaignId;
        uint256 budget;
        address owner;
        uint256 createdAt;
        uint256 eventCount;
        bytes32 merkleRoot;
        bool exists;
        uint256 escrowBalance;
        address publisher;
    }

    /// @notice Single immutable campaign event
    struct CampaignEvent {
        uint256 timestamp;
        EventType eventType;
        string data;            // JSON payload or IPFS CID
        bytes32 eventHash;      // keccak256 hash chain link
        bytes32 prevHash;       // Previous event hash (chain)
        address recorder;       // Who recorded this event
        uint256 blockNumber;    // Block for independent verification
        bool isOffChain;        // True if `data` is an IPFS CID
    }

    // ─── State Variables ────────────────────────────────────────

    mapping(string => Campaign) private campaigns;
    mapping(string => CampaignEvent[]) private campaignEvents;
    string[] private campaignIds;

    mapping(address => bool) public authorizedRecorders;
    mapping(address => bool) public authorizedOracles;
    address public admin;

    // ─── EIP-712 ────────────────────────────────────────────────

    bytes32 public constant DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");

    bytes32 public constant EVENT_TYPEHASH =
        keccak256("CampaignEvent(string campaignId,uint8 eventType,string data,uint256 nonce)");

    bytes32 public immutable DOMAIN_SEPARATOR;
    mapping(address => uint256) public nonces;

    // ─── Events ─────────────────────────────────────────────────

    event CampaignRegistered(
        string indexed campaignIdHash,
        string campaignId,
        uint256 budget,
        address owner,
        uint256 timestamp
    );

    event EventRecorded(
        string indexed campaignIdHash,
        string campaignId,
        EventType eventType,
        string data,
        bytes32 eventHash,
        bytes32 prevHash,
        address recorder,
        uint256 blockNumber
    );

    event RecorderAuthorized(address indexed recorder);
    event RecorderRevoked(address indexed recorder);

    event OracleAuthorized(address indexed oracle);
    event OracleRevoked(address indexed oracle);

    // ─── Modifiers ──────────────────────────────────────────────

    modifier onlyAdmin() {
        require(msg.sender == admin, "Not admin");
        _;
    }

    modifier onlyAuthorized() {
        require(
            msg.sender == admin || authorizedRecorders[msg.sender],
            "Not authorized"
        );
        _;
    }

    modifier campaignExists(string calldata _campaignId) {
        require(campaigns[_campaignId].exists, "Campaign does not exist");
        _;
    }

    // ─── Constructor ────────────────────────────────────────────

    constructor() {
        admin = msg.sender;
        authorizedRecorders[msg.sender] = true;

        DOMAIN_SEPARATOR = keccak256(
            abi.encode(
                DOMAIN_TYPEHASH,
                keccak256("AdTransparencyLedger"),
                keccak256("1"),
                block.chainid,
                address(this)
            )
        );
    }

    // ─── Admin Functions ────────────────────────────────────────

    /// @notice Authorize a new recorder address
    function authorizeRecorder(address _recorder) external onlyAdmin {
        authorizedRecorders[_recorder] = true;
        emit RecorderAuthorized(_recorder);
    }

    /// @notice Revoke a recorder's authorization
    function revokeRecorder(address _recorder) external onlyAdmin {
        authorizedRecorders[_recorder] = false;
        emit RecorderRevoked(_recorder);
    }

    /// @notice Authorize an automated oracle address
    function authorizeOracle(address _oracle) external onlyAdmin {
        authorizedOracles[_oracle] = true;
        emit OracleAuthorized(_oracle);
    }

    /// @notice Revoke an oracle
    function revokeOracle(address _oracle) external onlyAdmin {
        authorizedOracles[_oracle] = false;
        emit OracleRevoked(_oracle);
    }

    // ─── Core MVP Functions ─────────────────────────────────────

    /**
     * @notice Register a new campaign on the ledger
     * @param _campaignId Unique Google Ads campaign identifier
     * @param _budget Initial campaign budget
     */
    function registerCampaign(
        string calldata _campaignId,
        uint256 _budget
    ) external onlyAuthorized {
        require(!campaigns[_campaignId].exists, "Campaign already exists");
        require(bytes(_campaignId).length > 0, "Empty campaign ID");

        campaigns[_campaignId] = Campaign({
            campaignId: _campaignId,
            budget: _budget,
            owner: msg.sender,
            createdAt: block.timestamp,
            eventCount: 0,
            merkleRoot: bytes32(0),
            exists: true,
            escrowBalance: 0,
            publisher: address(0)
        });

        campaignIds.push(_campaignId);

        emit CampaignRegistered(
            _campaignId,
            _campaignId,
            _budget,
            msg.sender,
            block.timestamp
        );

        // Auto-record the initial budget event
        _appendEvent(_campaignId, EventType.BUDGET_SET, _uintToString(_budget), false, msg.sender);
    }

    /**
     * @notice Append an immutable event to a campaign's history
     * @param _campaignId Campaign to append to
     * @param _eventType Type of event
     * @param _data JSON payload or IPFS CID
     */
    function appendEvent(
        string calldata _campaignId,
        EventType _eventType,
        string calldata _data
    ) external onlyAuthorized campaignExists(_campaignId) {
        _appendEvent(_campaignId, _eventType, _data, false, msg.sender);
    }

    /**
     * @notice Append event with IPFS CID (hybrid off-chain)
     * @param _campaignId Campaign to append to
     * @param _eventType Type of event
     * @param _ipfsCid IPFS Content Identifier for off-chain data
     */
    function appendEventOffChain(
        string calldata _campaignId,
        EventType _eventType,
        string calldata _ipfsCid
    ) external onlyAuthorized campaignExists(_campaignId) {
        _appendEvent(_campaignId, _eventType, _ipfsCid, true, msg.sender);
    }

    /**
     * @notice Append event verified with EIP-712 signature
     * @param _campaignId Campaign to append to
     * @param _eventType Type of event
     * @param _data Event data
     * @param _signer Original signer address
     * @param _v Signature v
     * @param _r Signature r
     * @param _s Signature s
     */
    function appendEventWithSignature(
        string calldata _campaignId,
        EventType _eventType,
        string calldata _data,
        address _signer,
        uint8 _v,
        bytes32 _r,
        bytes32 _s
    ) external campaignExists(_campaignId) {
        require(authorizedRecorders[_signer] || _signer == admin, "Signer not authorized");

        // Verify EIP-712 signature
        bytes32 structHash = keccak256(
            abi.encode(
                EVENT_TYPEHASH,
                keccak256(bytes(_campaignId)),
                uint8(_eventType),
                keccak256(bytes(_data)),
                nonces[_signer]
            )
        );

        bytes32 digest = keccak256(
            abi.encodePacked("\x19\x01", DOMAIN_SEPARATOR, structHash)
        );

        address recovered = ecrecover(digest, _v, _r, _s);
        require(recovered == _signer, "Invalid signature");

        nonces[_signer]++;
        _appendEvent(_campaignId, _eventType, _data, false, _signer);
    }

    /**
     * @notice Batch append multiple events in a single transaction (gas optimization)
     * @param _campaignId Campaign to append to
     * @param _eventTypes Array of event types
     * @param _dataArray Array of event data
     */
    function batchAppendEvents(
        string calldata _campaignId,
        EventType[] calldata _eventTypes,
        string[] calldata _dataArray
    ) external onlyAuthorized campaignExists(_campaignId) {
        require(_eventTypes.length == _dataArray.length, "Arrays length mismatch");
        require(_eventTypes.length > 0, "Empty batch");
        require(_eventTypes.length <= 50, "Batch too large");

        for (uint256 i = 0; i < _eventTypes.length; i++) {
            _appendEvent(_campaignId, _eventTypes[i], _dataArray[i], false, msg.sender);
        }
    }

    // ─── Escrow & Dispute Resolution ────────────────────────────

    /**
     * @notice Lock funds into the campaign escrow
     * @param _campaignId Campaign ID
     * @param _publisher Address of the publisher receiving the funds if successful
     */
    function fundCampaign(string calldata _campaignId, address _publisher) external payable campaignExists(_campaignId) {
        require(msg.sender == campaigns[_campaignId].owner || msg.sender == admin, "Not campaign owner");
        require(msg.value > 0, "Must send ETH");
        
        campaigns[_campaignId].escrowBalance += msg.value;
        campaigns[_campaignId].publisher = _publisher;
    }

    /**
     * @notice Payout the publisher if the campaign data is verified
     * @param _campaignId Campaign ID
     */
    function payoutPublisher(string calldata _campaignId) external campaignExists(_campaignId) {
        require(msg.sender == campaigns[_campaignId].owner || msg.sender == admin, "Not authorized");
        uint256 amount = campaigns[_campaignId].escrowBalance;
        require(amount > 0, "No funds in escrow");
        require(campaigns[_campaignId].publisher != address(0), "Publisher not set");

        campaigns[_campaignId].escrowBalance = 0;
        (bool success, ) = campaigns[_campaignId].publisher.call{value: amount}("");
        require(success, "Transfer failed");
    }

    /**
     * @notice Automatically refunds the advertiser if the publisher's claimed root does not match the on-chain root
     * @param _campaignId Campaign ID
     * @param _publisherClaimedRoot The Merkle root the publisher claims
     */
    function triggerAuditAndRefund(string calldata _campaignId, bytes32 _publisherClaimedRoot) external campaignExists(_campaignId) {
        // Only admin or campaign owner can trigger
        require(msg.sender == admin || msg.sender == campaigns[_campaignId].owner, "Not authorized");
        
        bytes32 actualRoot = campaigns[_campaignId].merkleRoot;
        
        // If the publisher is trying to cheat and the roots don't match, refund the advertiser automatically.
        if (_publisherClaimedRoot != actualRoot) {
            uint256 amount = campaigns[_campaignId].escrowBalance;
            require(amount > 0, "No funds to refund");
            
            campaigns[_campaignId].escrowBalance = 0;
            (bool success, ) = campaigns[_campaignId].owner.call{value: amount}("");
            require(success, "Refund failed");
        } else {
            revert("Roots match, no discrepancy found");
        }
    }

    // ─── View Functions ─────────────────────────────────────────

    /// @notice Get campaign metadata
    function getCampaign(
        string calldata _campaignId
    ) external view campaignExists(_campaignId) returns (Campaign memory) {
        return campaigns[_campaignId];
    }

    /// @notice Get full event history for a campaign
    function getEventHistory(
        string calldata _campaignId
    ) external view campaignExists(_campaignId) returns (CampaignEvent[] memory) {
        return campaignEvents[_campaignId];
    }

    /// @notice Get a single event by index
    function getEvent(
        string calldata _campaignId,
        uint256 _index
    ) external view campaignExists(_campaignId) returns (CampaignEvent memory) {
        require(_index < campaignEvents[_campaignId].length, "Index out of bounds");
        return campaignEvents[_campaignId][_index];
    }

    /// @notice Get event count for a campaign
    function getEventCount(
        string calldata _campaignId
    ) external view campaignExists(_campaignId) returns (uint256) {
        return campaignEvents[_campaignId].length;
    }

    /// @notice Get total number of campaigns
    function getCampaignCount() external view returns (uint256) {
        return campaignIds.length;
    }

    /// @notice Get all campaign IDs
    function getAllCampaignIds() external view returns (string[] memory) {
        return campaignIds;
    }

    // ─── Verification Functions ─────────────────────────────────

    /**
     * @notice Verify the integrity of the entire hash chain for a campaign
     * @param _campaignId Campaign to verify
     * @return valid True if chain is intact
     * @return brokenAt Index where chain breaks (0 if valid)
     */
    function verifyEventChain(
        string calldata _campaignId
    ) external view campaignExists(_campaignId) returns (bool valid, uint256 brokenAt) {
        CampaignEvent[] storage events = campaignEvents[_campaignId];

        if (events.length == 0) return (true, 0);

        // Verify first event has zero prevHash
        bytes32 expectedHash = keccak256(
            abi.encodePacked(
                _campaignId,
                uint8(events[0].eventType),
                events[0].data,
                bytes32(0),
                events[0].timestamp
            )
        );
        if (events[0].eventHash != expectedHash || events[0].prevHash != bytes32(0)) {
            return (false, 0);
        }

        // Verify chain links
        for (uint256 i = 1; i < events.length; i++) {
            if (events[i].prevHash != events[i - 1].eventHash) {
                return (false, i);
            }

            expectedHash = keccak256(
                abi.encodePacked(
                    _campaignId,
                    uint8(events[i].eventType),
                    events[i].data,
                    events[i].prevHash,
                    events[i].timestamp
                )
            );

            if (events[i].eventHash != expectedHash) {
                return (false, i);
            }
        }

        return (true, 0);
    }

    /**
     * @notice Get the Merkle root for a campaign's events
     * @param _campaignId Campaign to get root for
     */
    function getMerkleRoot(
        string calldata _campaignId
    ) external view campaignExists(_campaignId) returns (bytes32) {
        return campaigns[_campaignId].merkleRoot;
    }

    /**
     * @notice Verify a Merkle proof for event inclusion
     * @param _campaignId Campaign ID
     * @param _eventIndex Index of event to verify
     * @param _proof Merkle proof (array of sibling hashes)
     * @return True if proof is valid
     */
    function verifyMerkleProof(
        string calldata _campaignId,
        uint256 _eventIndex,
        bytes32[] calldata _proof
    ) external view campaignExists(_campaignId) returns (bool) {
        require(_eventIndex < campaignEvents[_campaignId].length, "Index out of bounds");

        bytes32 leaf = campaignEvents[_campaignId][_eventIndex].eventHash;
        bytes32 computedRoot = leaf;

        for (uint256 i = 0; i < _proof.length; i++) {
            if (_eventIndex % 2 == 0) {
                computedRoot = keccak256(abi.encodePacked(computedRoot, _proof[i]));
            } else {
                computedRoot = keccak256(abi.encodePacked(_proof[i], computedRoot));
            }
            _eventIndex /= 2;
        }

        return computedRoot == campaigns[_campaignId].merkleRoot;
    }

    // ─── Internal Functions ─────────────────────────────────────

    /**
     * @dev Internal append with hash chaining and Merkle root update
     */
    function _appendEvent(
        string memory _campaignId,
        EventType _eventType,
        string memory _data,
        bool _isOffChain,
        address _recorder
    ) internal {
        if (_eventType == EventType.DELIVERY) {
            require(authorizedOracles[_recorder] || _recorder == admin, "DELIVERY events restricted to Oracles");
        }

        CampaignEvent[] storage events = campaignEvents[_campaignId];
        bytes32 prevHash = events.length > 0
            ? events[events.length - 1].eventHash
            : bytes32(0);

        bytes32 eventHash = keccak256(
            abi.encodePacked(
                _campaignId,
                uint8(_eventType),
                _data,
                prevHash,
                block.timestamp
            )
        );

        events.push(CampaignEvent({
            timestamp: block.timestamp,
            eventType: _eventType,
            data: _data,
            eventHash: eventHash,
            prevHash: prevHash,
            recorder: _recorder,
            blockNumber: block.number,
            isOffChain: _isOffChain
        }));

        campaigns[_campaignId].eventCount++;

        // Update Merkle root
        _updateMerkleRoot(_campaignId);

        emit EventRecorded(
            _campaignId,
            _campaignId,
            _eventType,
            _data,
            eventHash,
            prevHash,
            _recorder,
            block.number
        );
    }

    /**
     * @dev Recompute Merkle root from all event hashes
     *      Uses a simple binary Merkle construction
     */
    function _updateMerkleRoot(string memory _campaignId) internal {
        CampaignEvent[] storage events = campaignEvents[_campaignId];
        uint256 n = events.length;

        if (n == 0) {
            campaigns[_campaignId].merkleRoot = bytes32(0);
            return;
        }

        // Build leaf layer
        bytes32[] memory layer = new bytes32[](n);
        for (uint256 i = 0; i < n; i++) {
            layer[i] = events[i].eventHash;
        }

        // Build tree bottom-up
        while (layer.length > 1) {
            uint256 newLen = (layer.length + 1) / 2;
            bytes32[] memory newLayer = new bytes32[](newLen);

            for (uint256 i = 0; i < newLen; i++) {
                if (2 * i + 1 < layer.length) {
                    newLayer[i] = keccak256(
                        abi.encodePacked(layer[2 * i], layer[2 * i + 1])
                    );
                } else {
                    newLayer[i] = layer[2 * i]; // Odd node promoted
                }
            }
            layer = newLayer;
        }

        campaigns[_campaignId].merkleRoot = layer[0];
    }

    /**
     * @dev Convert uint to string (for auto-recording budget)
     */
    function _uintToString(uint256 value) internal pure returns (string memory) {
        if (value == 0) return "0";

        uint256 temp = value;
        uint256 digits;
        while (temp != 0) {
            digits++;
            temp /= 10;
        }

        bytes memory buffer = new bytes(digits);
        while (value != 0) {
            digits--;
            buffer[digits] = bytes1(uint8(48 + (value % 10)));
            value /= 10;
        }

        return string(buffer);
    }

    // ─── No Update/Delete Functions ─────────────────────────────
    // Immutability is enforced by design:
    // - No function exists to modify past events
    // - No function exists to delete events
    // - Hash chaining ensures any tampering is detectable
    // - Merkle root validates inclusion of all events
}
