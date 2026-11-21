export const POLYGON_CHAIN_ID = 137;
export const USDC_DECIMALS = 6;
export const PLATFORM_FEE_NUMERATOR = 15n;
export const PLATFORM_FEE_DENOMINATOR = 1000n;

// Address supplied in the project brief: token contract, not the wagering escrow contract.
export const USDC_ADDRESS = "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174" as const;

// No deployed Cryptum wagering address or verified ABI was supplied in the workspace.
// Keep this unset and refuse all writes until the project owner supplies the deployment details.
export const CRYPTUM_CONTRACT_ADDRESS: `0x${string}` | undefined = undefined;
export const WAGERING_WRITES_ENABLED = false;
