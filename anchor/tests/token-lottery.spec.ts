import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { TokenLottery } from "../target/types/token_lottery";
import { TOKEN_PROGRAM_ID } from "@coral-xyz/anchor/dist/cjs/utils/token";

describe("tokenlottery", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const wallet = provider.wallet as anchor.Wallet;

  const program = anchor.workspace.TokenLottery as Program<TokenLottery>;

  const TOKEN_METADATA_PROGRAM_ID = new anchor.web3.PublicKey("metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s");

  it("should init", async () => {
    const initConfigIx = await program.methods.initializeConfig(new anchor.BN(0), new anchor.BN(1864337399), new anchor.BN(10000)).instruction();

    const blockhashWithContext = await provider.connection.getLatestBlockhash();

    const tx = new anchor.web3.Transaction({ feePayer: provider.wallet.publicKey, blockhash: blockhashWithContext.blockhash, lastValidBlockHeight: blockhashWithContext.lastValidBlockHeight }).add(initConfigIx);

    const signature = await anchor.web3.sendAndConfirmTransaction(provider.connection, tx, [wallet.payer]);
    console.log("Your transaction signature:", signature);

    const mint = anchor.web3.PublicKey.findProgramAddressSync([Buffer.from("collection_mint")], program.programId)[0];

    const metadata = anchor.web3.PublicKey.findProgramAddressSync([Buffer.from("metadata"), TOKEN_METADATA_PROGRAM_ID.toBuffer(), mint.toBuffer()], TOKEN_METADATA_PROGRAM_ID)[0];

    const masterEdition = anchor.web3.PublicKey.findProgramAddressSync([Buffer.from("metadata"), TOKEN_METADATA_PROGRAM_ID.toBuffer(), mint.toBuffer(), Buffer.from("edition")], TOKEN_METADATA_PROGRAM_ID)[0];

    const initLotteryIx = await program.methods.initializeLottery().accounts({ masterEdition: masterEdition, metadata: metadata, tokenProgram: TOKEN_PROGRAM_ID }).instruction();

    const initLotteryTx = new anchor.web3.Transaction({ feePayer: provider.wallet.publicKey, blockhash: blockhashWithContext.blockhash, lastValidBlockHeight: blockhashWithContext.lastValidBlockHeight }).add(initLotteryIx);

    const initLotterySignature = await anchor.web3.sendAndConfirmTransaction(provider.connection, initLotteryTx, [wallet.payer], { skipPreflight: true });
    console.log("Your initLottery signature", initLotterySignature);
  });
});