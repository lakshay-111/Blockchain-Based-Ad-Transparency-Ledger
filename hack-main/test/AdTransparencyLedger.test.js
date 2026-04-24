import { expect } from "chai";
import pkg from "hardhat";
const { ethers } = pkg;

describe("AdTransparencyLedger", function () {
  let ledger;
  let admin, recorder, unauthorized;

  beforeEach(async function () {
    [admin, recorder, unauthorized] = await ethers.getSigners();
    const Ledger = await ethers.getContractFactory("AdTransparencyLedger");
    ledger = await Ledger.deploy();
    await ledger.waitForDeployment();
  });

  // ─── Campaign Registration ──────────────────────────────────

  describe("Campaign Registration", function () {
    it("should register a new campaign", async function () {
      await ledger.registerCampaign("CAMP-001", 50000);
      const campaign = await ledger.getCampaign("CAMP-001");
      expect(campaign.campaignId).to.equal("CAMP-001");
      expect(campaign.budget).to.equal(50000);
      expect(campaign.owner).to.equal(admin.address);
      expect(campaign.exists).to.be.true;
    });

    it("should reject duplicate campaign IDs", async function () {
      await ledger.registerCampaign("CAMP-001", 50000);
      await expect(
        ledger.registerCampaign("CAMP-001", 60000)
      ).to.be.revertedWith("Campaign already exists");
    });

    it("should reject empty campaign IDs", async function () {
      await expect(
        ledger.registerCampaign("", 50000)
      ).to.be.revertedWith("Empty campaign ID");
    });

    it("should auto-record initial budget event on registration", async function () {
      await ledger.registerCampaign("CAMP-001", 50000);
      const events = await ledger.getEventHistory("CAMP-001");
      expect(events.length).to.equal(1);
      expect(events[0].eventType).to.equal(0n); // BUDGET_SET
      expect(events[0].data).to.equal("50000");
    });

    it("should track campaign count", async function () {
      await ledger.registerCampaign("CAMP-001", 50000);
      await ledger.registerCampaign("CAMP-002", 75000);
      expect(await ledger.getCampaignCount()).to.equal(2);
    });

    it("should return all campaign IDs", async function () {
      await ledger.registerCampaign("CAMP-001", 50000);
      await ledger.registerCampaign("CAMP-002", 75000);
      const ids = await ledger.getAllCampaignIds();
      expect(ids).to.deep.equal(["CAMP-001", "CAMP-002"]);
    });
  });

  // ─── Event Appending ────────────────────────────────────────

  describe("Event Appending", function () {
    beforeEach(async function () {
      await ledger.registerCampaign("CAMP-001", 50000);
    });

    it("should append an event", async function () {
      await ledger.appendEvent(
        "CAMP-001",
        1, // STATUS_UPDATE
        '{"status":"active","impressions":1500}'
      );
      const events = await ledger.getEventHistory("CAMP-001");
      expect(events.length).to.equal(2); // 1 auto + 1 manual
      expect(events[1].eventType).to.equal(1n);
    });

    it("should record correct event metadata", async function () {
      await ledger.appendEvent("CAMP-001", 2, '{"deliveries":500}');
      const evt = await ledger["getEvent(string,uint256)"]("CAMP-001", 1);
      expect(evt.recorder).to.equal(admin.address);
      expect(evt.blockNumber).to.be.gt(0);
      expect(evt.timestamp).to.be.gt(0);
    });

    it("should reject events for non-existent campaigns", async function () {
      await expect(
        ledger.appendEvent("CAMP-999", 1, "data")
      ).to.be.revertedWith("Campaign does not exist");
    });

    it("should emit EventRecorded event", async function () {
      await expect(
        ledger.appendEvent("CAMP-001", 1, '{"status":"paused"}')
      ).to.emit(ledger, "EventRecorded");
    });
  });

  // ─── Access Control ──────────────────────────────────────────

  describe("Access Control", function () {
    it("should reject unauthorized campaign registration", async function () {
      await expect(
        ledger.connect(unauthorized).registerCampaign("CAMP-001", 50000)
      ).to.be.revertedWith("Not authorized");
    });

    it("should reject unauthorized event appending", async function () {
      await ledger.registerCampaign("CAMP-001", 50000);
      await expect(
        ledger.connect(unauthorized).appendEvent("CAMP-001", 1, "data")
      ).to.be.revertedWith("Not authorized");
    });

    it("should allow authorized recorders", async function () {
      await ledger.authorizeRecorder(recorder.address);
      await ledger.connect(recorder).registerCampaign("CAMP-001", 50000);
      const campaign = await ledger.getCampaign("CAMP-001");
      expect(campaign.exists).to.be.true;
    });

    it("should allow admin to revoke recorder", async function () {
      await ledger.authorizeRecorder(recorder.address);
      await ledger.revokeRecorder(recorder.address);
      await expect(
        ledger.connect(recorder).registerCampaign("CAMP-001", 50000)
      ).to.be.revertedWith("Not authorized");
    });

    it("should reject non-admin authorization changes", async function () {
      await expect(
        ledger.connect(unauthorized).authorizeRecorder(recorder.address)
      ).to.be.revertedWith("Not admin");
    });
  });

  // ─── Hash Chaining ──────────────────────────────────────────

  describe("Hash Chaining", function () {
    beforeEach(async function () {
      await ledger.registerCampaign("CAMP-001", 50000);
    });

    it("first event should have zero prevHash", async function () {
      const events = await ledger.getEventHistory("CAMP-001");
      expect(events[0].prevHash).to.equal(ethers.ZeroHash);
    });

    it("subsequent events should chain to previous hash", async function () {
      await ledger.appendEvent("CAMP-001", 1, "update-1");
      await ledger.appendEvent("CAMP-001", 2, "delivery-1");

      const events = await ledger.getEventHistory("CAMP-001");
      expect(events[1].prevHash).to.equal(events[0].eventHash);
      expect(events[2].prevHash).to.equal(events[1].eventHash);
    });

    it("each event should have a unique hash", async function () {
      await ledger.appendEvent("CAMP-001", 1, "update-1");
      await ledger.appendEvent("CAMP-001", 1, "update-2");

      const events = await ledger.getEventHistory("CAMP-001");
      const hashes = events.map((e) => e.eventHash);
      const unique = new Set(hashes);
      expect(unique.size).to.equal(hashes.length);
    });

    it("should verify a valid hash chain", async function () {
      await ledger.appendEvent("CAMP-001", 1, "update-1");
      await ledger.appendEvent("CAMP-001", 2, "delivery-1");
      await ledger.appendEvent("CAMP-001", 3, "pause-1");

      const [valid, brokenAt] = await ledger.verifyEventChain("CAMP-001");
      expect(valid).to.be.true;
      expect(brokenAt).to.equal(0);
    });
  });

  // ─── Merkle Tree ────────────────────────────────────────────

  describe("Merkle Tree", function () {
    beforeEach(async function () {
      await ledger.registerCampaign("CAMP-001", 50000);
    });

    it("should compute a Merkle root after events", async function () {
      const root = await ledger.getMerkleRoot("CAMP-001");
      expect(root).to.not.equal(ethers.ZeroHash);
    });

    it("should update Merkle root with each new event", async function () {
      const root1 = await ledger.getMerkleRoot("CAMP-001");
      await ledger.appendEvent("CAMP-001", 1, "update-1");
      const root2 = await ledger.getMerkleRoot("CAMP-001");
      expect(root1).to.not.equal(root2);
    });
  });

  // ─── Batch Operations ───────────────────────────────────────

  describe("Batch Operations", function () {
    beforeEach(async function () {
      await ledger.registerCampaign("CAMP-001", 50000);
    });

    it("should batch append multiple events", async function () {
      await ledger.batchAppendEvents(
        "CAMP-001",
        [1, 2, 1],
        ["status-1", "delivery-1", "status-2"]
      );
      const count = await ledger.getEventCount("CAMP-001");
      expect(count).to.equal(4); // 1 auto + 3 batch
    });

    it("should reject mismatched batch arrays", async function () {
      await expect(
        ledger.batchAppendEvents("CAMP-001", [1, 2], ["only-one"])
      ).to.be.revertedWith("Arrays length mismatch");
    });

    it("should reject empty batch", async function () {
      await expect(
        ledger.batchAppendEvents("CAMP-001", [], [])
      ).to.be.revertedWith("Empty batch");
    });

    it("should maintain hash chain in batch", async function () {
      await ledger.batchAppendEvents(
        "CAMP-001",
        [1, 2, 3],
        ["data-1", "data-2", "data-3"]
      );
      const [valid] = await ledger.verifyEventChain("CAMP-001");
      expect(valid).to.be.true;
    });
  });

  // ─── Off-chain (IPFS) Storage ───────────────────────────────

  describe("Off-chain Storage", function () {
    it("should store IPFS CID as off-chain event", async function () {
      await ledger.registerCampaign("CAMP-001", 50000);
      await ledger.appendEventOffChain(
        "CAMP-001",
        2,
        "QmXoypizjW3WknFiJnKLwHCnL72vedxjQkDDP1mXWo6uco"
      );
      const evt = await ledger["getEvent(string,uint256)"]("CAMP-001", 1);
      expect(evt.isOffChain).to.be.true;
      expect(evt.data).to.equal(
        "QmXoypizjW3WknFiJnKLwHCnL72vedxjQkDDP1mXWo6uco"
      );
    });
  });

  // ─── EIP-712 Signature Verification ─────────────────────────

  describe("EIP-712 Signature", function () {
    it("should accept valid EIP-712 signed event", async function () {
      await ledger.registerCampaign("CAMP-001", 50000);

      const domain = {
        name: "AdTransparencyLedger",
        version: "1",
        chainId: (await ethers.provider.getNetwork()).chainId,
        verifyingContract: await ledger.getAddress(),
      };

      const types = {
        CampaignEvent: [
          { name: "campaignId", type: "string" },
          { name: "eventType", type: "uint8" },
          { name: "data", type: "string" },
          { name: "nonce", type: "uint256" },
        ],
      };

      const nonce = await ledger.nonces(admin.address);

      const value = {
        campaignId: "CAMP-001",
        eventType: 1,
        data: '{"status":"active"}',
        nonce: nonce,
      };

      const signature = await admin.signTypedData(domain, types, value);
      const { v, r, s } = ethers.Signature.from(signature);

      await ledger.appendEventWithSignature(
        "CAMP-001",
        1,
        '{"status":"active"}',
        admin.address,
        v,
        r,
        s
      );

      const events = await ledger.getEventHistory("CAMP-001");
      expect(events.length).to.equal(2); // 1 auto + 1 signed
    });

    it("should reject invalid signature", async function () {
      await ledger.registerCampaign("CAMP-001", 50000);

      await expect(
        ledger.appendEventWithSignature(
          "CAMP-001",
          1,
          "data",
          admin.address,
          27,
          ethers.ZeroHash,
          ethers.ZeroHash
        )
      ).to.be.revertedWith("Invalid signature");
    });
  });

  // ─── Immutability ───────────────────────────────────────────

  describe("Immutability", function () {
    it("should NOT have any update or delete functions", async function () {
      const abi = ledger.interface.fragments;
      const functionNames = abi
        .filter((f) => f.type === "function")
        .map((f) => f.name);

      expect(functionNames).to.not.include("updateEvent");
      expect(functionNames).to.not.include("deleteEvent");
      expect(functionNames).to.not.include("modifyEvent");
      expect(functionNames).to.not.include("removeEvent");
      expect(functionNames).to.not.include("editEvent");
      expect(functionNames).to.not.include("removeCampaign");
      expect(functionNames).to.not.include("deleteCampaign");
    });

    it("events should be permanently stored", async function () {
      await ledger.registerCampaign("CAMP-001", 50000);
      await ledger.appendEvent("CAMP-001", 1, "immutable-data");

      const evt1 = await ledger["getEvent(string,uint256)"]("CAMP-001", 1);
      const evt2 = await ledger["getEvent(string,uint256)"]("CAMP-001", 1);
      expect(evt1.data).to.equal(evt2.data);
      expect(evt1.eventHash).to.equal(evt2.eventHash);
    });
  });

  // ─── Gas Usage Report ───────────────────────────────────────

  describe("Gas Usage", function () {
    it("should report gas for single event append", async function () {
      await ledger.registerCampaign("CAMP-001", 50000);
      const tx = await ledger.appendEvent("CAMP-001", 1, "gas-test");
      const receipt = await tx.wait();
      console.log(`    ⛽ Single append gas: ${receipt.gasUsed.toString()}`);
    });

    it("should report gas for batch append (3 events)", async function () {
      await ledger.registerCampaign("CAMP-001", 50000);
      const tx = await ledger.batchAppendEvents(
        "CAMP-001",
        [1, 2, 3],
        ["data-1", "data-2", "data-3"]
      );
      const receipt = await tx.wait();
      console.log(`    ⛽ Batch (3) append gas: ${receipt.gasUsed.toString()}`);
      console.log(
        `    ⛽ Per-event in batch: ${(
          receipt.gasUsed / 3n
        ).toString()}`
      );
    });
  });
});
