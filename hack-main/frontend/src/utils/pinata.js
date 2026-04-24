export async function uploadJSONToPinata(jsonData, name = 'Dashboard_Event') {
  try {
    const jwt = import.meta.env.VITE_PINATA_JWT;
    if (!jwt) {
      throw new Error("Pinata JWT is missing in .env");
    }

    const response = await fetch("https://api.pinata.cloud/pinning/pinJSONToIPFS", {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${jwt}`
      },
      body: JSON.stringify({
        pinataContent: jsonData,
        pinataMetadata: {
          name: name
        }
      })
    });

    if (!response.ok) {
      const errorData = await response.text();
      console.error("Pinata Error:", errorData);
      throw new Error(`Failed to pin to IPFS: ${response.statusText}`);
    }

    const result = await response.json();
    // Returns the CID
    return result.IpfsHash;
  } catch (error) {
    console.error("Pinata upload failed:", error);
    throw error;
  }
}

export async function fetchFromIPFS(cid) {
  try {
    const cleanCid = cid.replace('ipfs://', '');
    const response = await fetch(`https://gateway.pinata.cloud/ipfs/${cleanCid}`, {
      // Small timeout to prevent long hangs on fresh hashes
      signal: AbortSignal.timeout(5000)
    });
    
    if (!response.ok) {
       throw new Error(`Failed to fetch IPFS CID: ${response.statusText}`);
    }
    
    return await response.json();
  } catch (error) {
    console.warn("IPFS fetch failed, likely propagating across network:", error);
    return null;
  }
}
