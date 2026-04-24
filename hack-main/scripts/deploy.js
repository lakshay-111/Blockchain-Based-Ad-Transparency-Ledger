import pkg from "hardhat";
const { ethers, run, network } = pkg;

async function main() {
  console.log("🚀 Deploying AdTransparencyLedger...");
  console.log(`   Network: ${network.name}`);

  const [deployer] = await ethers.getSigners();
  console.log(`   Deployer: ${deployer.address}`);

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log(`   Balance: ${ethers.formatEther(balance)} ETH`);

  // Deploy
  const Ledger = await ethers.getContractFactory("AdTransparencyLedger");
  const ledger = await Ledger.deploy();
  await ledger.waitForDeployment();

  const address = await ledger.getAddress();
  console.log(`\n✅ AdTransparencyLedger deployed to: ${address}`);
  console.log(`   Admin: ${deployer.address}`);

  // Verify on Etherscan if not localhost
  if (network.name !== "hardhat" && network.name !== "localhost") {
    console.log("\n⏳ Waiting for block confirmations...");
    await ledger.deploymentTransaction().wait(5);

    console.log("🔍 Verifying on Etherscan...");
    try {
      await run("verify:verify", {
        address: address,
        constructorArguments: [],
      });
      console.log("✅ Verified on Etherscan!");
    } catch (err) {
      console.log("⚠️  Verification failed:", err.message);
    }
  }

  // Save deployment info
  const deploymentInfo = {
    network: network.name,
    contractAddress: address,
    deployer: deployer.address,
    deployedAt: new Date().toISOString(),
    blockNumber: (await ethers.provider.getBlockNumber()).toString(),
  };

  console.log("\n📋 Deployment Info:");
  console.log(JSON.stringify(deploymentInfo, null, 2));

  // Write to frontend ABI directory
  const fs = await import("fs");
  const path = await import("path");
  const artifact = await pkg.artifacts.readArtifact("AdTransparencyLedger");

  const abiDir = path.default.join("frontend", "src", "abi");
  fs.mkdirSync(abiDir, { recursive: true });

  fs.writeFileSync(
    path.default.join(abiDir, "AdTransparencyLedger.json"),
    JSON.stringify({ abi: artifact.abi, address: address }, null, 2)
  );
  console.log("\n📁 ABI + address saved to frontend/src/abi/");

  return address;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
