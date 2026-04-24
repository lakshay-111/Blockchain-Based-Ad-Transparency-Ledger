import pkg from "hardhat";
const { ethers } = pkg;
import fs from "fs";

async function main() {
  const abiPath = "frontend/src/abi/AdTransparencyLedger.json";
  const { abi, address } = JSON.parse(fs.readFileSync(abiPath, "utf8"));
  const ledger = await ethers.getContractAt(abi, address);
  
  // Authorizing the user's explicit wallet address
  const userAddress = "0xabeb718a38dc48b898e81ab4111ebd091c848fee";
  
  console.log(`Authorizing ${userAddress}...`);
  const tx = await ledger.authorizeRecorder(userAddress);
  await tx.wait();
  console.log("✅ User authorized to record events!");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
