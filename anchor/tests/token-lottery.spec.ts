import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { TokenLottery } from "../target/types/token_lottery";
import {
  getAssociatedTokenAddressSync,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import * as sb from "@switchboard-xyz/on-demand";
import SwitchboardIDL from "./switchboard.json";
import { ComputeBudgetProgram, SYSVAR_RENT_PUBKEY } from "@solana/web3.js";

// ./token-lottery/setup/start-validator.sh
const TOKEN_METADATA_PROGRAM_ID = new anchor.web3.PublicKey(
  "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s"
);

describe("token-lottery", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const connection = provider.connection;
  const wallet = provider.wallet as anchor.Wallet;

  const program = anchor.workspace.TokenLottery as Program<TokenLottery>;

  // PDAs we must compute to match your Rust seeds:
  let tokenLotteryPda: anchor.web3.PublicKey;
  let collectionMintPda: anchor.web3.PublicKey;
  let collectionMetadataPda: anchor.web3.PublicKey;
  let collectionMasterEditionPda: anchor.web3.PublicKey;
  let collectionTokenAccountPda: anchor.web3.PublicKey;

  const rngKp = anchor.web3.Keypair.generate();

  let slot;
  let endSlot: number;

  const SWITCHBOARD_QUEUE = new anchor.web3.PublicKey("A43DyUGA7s8eXPxqEjJY6EBu1KKbNgfxF8h17VAHn13w");

  before("load switchboard program", async () => {
    // IMPORTANT: this matches your Rust seed: seeds = [b"token_lottery"]
    [tokenLotteryPda] = anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from("token_lottery")],
      program.programId
    );

    // collection mint PDA (matches your Rust: seeds = [b"collection_mint"])
    [collectionMintPda] = anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from("collection_mint")],
      program.programId
    );

    // Metaplex PDAs for the collection mint
    [collectionMetadataPda] = anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from("metadata"), TOKEN_METADATA_PROGRAM_ID.toBuffer(), collectionMintPda.toBuffer()],
      TOKEN_METADATA_PROGRAM_ID
    );

    [collectionMasterEditionPda] = anchor.web3.PublicKey.findProgramAddressSync(
      [
        Buffer.from("metadata"),
        TOKEN_METADATA_PROGRAM_ID.toBuffer(),
        collectionMintPda.toBuffer(),
        Buffer.from("edition"),
      ],
      TOKEN_METADATA_PROGRAM_ID
    );

    // collection ATA (owner = collectionMintPda because your Rust uses collection_mint as authority)
    collectionTokenAccountPda = getAssociatedTokenAddressSync(
      collectionMintPda,
      collectionMintPda,
      true);


    /* const switchboardIDL = await anchor.Program.fetchIdl(sb.SB_ON_DEMAND_PID, { connection: new anchor.web3.Connection("https://api.mainnet-beta.solana.com") }) as anchor.Idl;

    var fs = require("fs");
    fs.writeFile("switchboard1.json", JSON.stringify(switchboardIDL), function (err) {
      if (err) {
        console.log(err);
      }
    });

    const switchboardProgram = new anchor.Program(switchboardIDL, provider); */
  });

  async function buyTicketOnce() {
    // fetch current ticket_num from on-chain token_lottery
    const lotteryAccount = await program.account.tokenLottery.fetch(tokenLotteryPda);
    const ticketNum = lotteryAccount.ticketNum.toNumber();

    // seed is ticket_num little-endian u64
    const ticketNumBuffer = Buffer.alloc(8);
    ticketNumBuffer.writeBigUInt64LE(BigInt(ticketNum));

    // ticket mint PDA derived the same way as in Rust:
    const [ticketMintPda] = anchor.web3.PublicKey.findProgramAddressSync([ticketNumBuffer], program.programId);

    const destination = getAssociatedTokenAddressSync(ticketMintPda, wallet.publicKey);

    const [ticketMetadataPda] = anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from("metadata"), TOKEN_METADATA_PROGRAM_ID.toBuffer(), ticketMintPda.toBuffer()],
      TOKEN_METADATA_PROGRAM_ID
    );
    const [ticketMasterEditionPda] = anchor.web3.PublicKey.findProgramAddressSync(
      [
        Buffer.from("metadata"),
        TOKEN_METADATA_PROGRAM_ID.toBuffer(),
        ticketMintPda.toBuffer(),
        Buffer.from("edition"),
      ],
      TOKEN_METADATA_PROGRAM_ID
    );

    const buyIx = await program.methods
      .buyTicket()
      .accounts({
        payer: wallet.publicKey,
        tokenLottery: tokenLotteryPda,
        ticketMint: ticketMintPda,
        destination,
        metadata: ticketMetadataPda,
        masterEdition: ticketMasterEditionPda,
        collectionMetadata: collectionMetadataPda,
        collectionMasterEdition: collectionMasterEditionPda,
        collectionMint: collectionMintPda,
        tokenMetadataProgram: TOKEN_METADATA_PROGRAM_ID,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: anchor.web3.SystemProgram.programId,
        rent: SYSVAR_RENT_PUBKEY
      })
      .instruction();

    const modifyComputeUnits = ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 });
    const addPriorityFee = ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 1 });

    const blockhashWithContext = await connection.getLatestBlockhash();

    const tx = new anchor.web3.Transaction({
      feePayer: wallet.payer.publicKey,
      blockhash: blockhashWithContext.blockhash,
      lastValidBlockHeight: blockhashWithContext.lastValidBlockHeight,
    }).add(modifyComputeUnits).add(addPriorityFee)
      .add(buyIx);

    const sig = await anchor.web3.sendAndConfirmTransaction(connection, tx, [wallet.payer]);

    console.log(`Ticket #${ticketNum} purchased:`, sig);
  }

  it("Is initialized!", async () => {
    slot = await connection.getSlot();
    endSlot = slot + 8;
    console.log("Current slot", slot);

    // Check if already initialized to avoid "already in use" errors if validator wasn't reset
    const accountInfo = await connection.getAccountInfo(tokenLotteryPda);
    if (accountInfo) {
      console.log("Lottery already initialized, skipping init block.");
      return;
    }
    // initializeConfig instruction (creates token_lottery)
    const initConfigIx = await program.methods
      .initializeConfig(new anchor.BN(slot), new anchor.BN(endSlot), new anchor.BN(10000))
      .instruction();

    // initializeLottery instruction (creates collection mint + metadata + master edition + collection ATA)
    const initLotteryIx = await program.methods
      .initializeLottery()
      .accounts({
        metadata: collectionMetadataPda,
        masterEdition: collectionMasterEditionPda,
        tokenProgram: TOKEN_PROGRAM_ID
      })
      .instruction();

    const tx = new anchor.web3.Transaction()
      .add(initConfigIx)
      .add(initLotteryIx);

    const sig = await anchor.web3.sendAndConfirmTransaction(connection, tx, [wallet.payer]);
    console.log("initializeConfig + initializeLottery sig:", sig);
  });

  it("Is buying tickets!", async () => {
    // buy a few tickets
    await buyTicketOnce();
    await buyTicketOnce();
    await buyTicketOnce();
    await buyTicketOnce();
    await buyTicketOnce();

    try {
      const sbProgram = new anchor.Program(SwitchboardIDL as anchor.Idl, provider);

      console.log("Creating randomness account...");

      const [randomness, createRandomnessIx] = await sb.Randomness.create(sbProgram, rngKp, SWITCHBOARD_QUEUE);

      console.log("Randomness account pubkey:", randomness.pubkey.toString());

      const createRandomnessTx = new anchor.web3.Transaction()
        .add(ComputeBudgetProgram.setComputeUnitLimit({ units: 200_000 }), createRandomnessIx);

      const blockhashContext = await connection.getLatestBlockhashAndContext();

      await anchor.web3.sendAndConfirmTransaction(connection, createRandomnessTx, [wallet.payer, rngKp]);

      console.log("Committing randomness (Manual instruction build)...");

      // Use the first oracle from the local validator setup (oracle0.json -> 3Nv1DJdf7163FcB5dFEQGKbw6dUK4HqtwuUcyUf3DWni)
      // We manually build the commit instruction to avoid SDK's internal fetching which fails
      // due to discriminator mismatch between cloned accounts and on-demand IDL
      const oraclePk = new anchor.web3.PublicKey("3Nv1DJdf7163FcB5dFEQGKbw6dUK4HqtwuUcyUf3DWni");

      // Manually construct the randomness_commit instruction
      const SLOT_HASHES_SYSVAR_ID = new anchor.web3.PublicKey("SysvarS1otHashes111111111111111111111111111");
      const sbCommitIx = await sbProgram.methods.randomnessCommit({})
        .accounts({
          randomness: randomness.pubkey,
          queue: SWITCHBOARD_QUEUE,
          oracle: oraclePk,
          recentSlothashes: SLOT_HASHES_SYSVAR_ID,
          authority: wallet.publicKey,
        })
        .instruction();

      const commitIx = await program.methods.commitRandomness().accounts({ payer: wallet.publicKey, tokenLottery: tokenLotteryPda, randomnessAccount: randomness.pubkey }).instruction();

      const commitTx = new anchor.web3.Transaction()
        .add(ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 }), sbCommitIx, commitIx);

      const commitSignature = await anchor.web3.sendAndConfirmTransaction(connection, commitTx, [wallet.payer]);

      console.log("✅ Randomness committed:", commitSignature);

      console.log("Revealing winner...");

      const sbRevealIx = await randomness.revealIx();
      const revealWinnerIx = await program.methods.revealWinner().accounts({ randomnessAccount: randomness.pubkey, tokenLottery: tokenLotteryPda }).instruction();

      const revealTx = await sb.asV0Tx({
        connection: sbProgram.provider.connection,
        ixs: [
          sbRevealIx,
          revealWinnerIx
        ],
        payer: wallet.publicKey,
        signers: [wallet.payer],
        computeUnitPrice: 75_000,
        computeUnitLimitMultiple: 1.3
      });

      const revealSignature = await connection.sendTransaction(revealTx);
      await connection.confirmTransaction({ signature: commitSignature, blockhash: blockhashContext.value.blockhash, lastValidBlockHeight: blockhashContext.value.lastValidBlockHeight });

      console.log("✅ Winner revealed:", revealSignature);

    } catch (error: any) {
      console.error("❌ Switchboard/Commit error:", error.message);
      if (error.logs) {
        console.error("Transaction logs:", error.logs);
      }
      throw error;
    }

    const claimIx = await program.methods.claimWinnings().accounts({ tokenProgram: TOKEN_PROGRAM_ID }).instruction();

    const claimBlockhashWithContext = await provider.connection.getLatestBlockhash();
    const claimTx = new anchor.web3.Transaction({ feePayer: provider.wallet.publicKey, blockhash: claimBlockhashWithContext.blockhash, lastValidBlockHeight: claimBlockhashWithContext.lastValidBlockHeight }).add(claimIx);

    const claimSignature = await anchor.web3.sendAndConfirmTransaction(provider.connection, claimTx, [wallet.payer], { skipPreflight: true });

    console.log("✅ Claimed winnings:", claimSignature);
  });
});
