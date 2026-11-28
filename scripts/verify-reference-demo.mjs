import { readFileSync } from "node:fs";
import { Connection, PublicKey } from "@solana/web3.js";
import { getAccount, getMint } from "@solana/spl-token";
import { AnchorProvider, Program } from "@anchor-lang/core";

const rpc = "https://api.devnet.solana.com";
const genesis = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
const c = new Connection(rpc, "confirmed");
if ((await c.getGenesisHash()) !== genesis)
  throw new Error("RPC genesis mismatch");
const a = {
  program: "3RV7NRVSTabzrkuKywR3YNXazG8JSJcDo1v6BbD9Nwet",
  startup: "FD9pYMVGvddNJwUDHWscGWN9g5UWcoLcyf9gySRUVpA8",
  mint: "Dwm8jCcQCTdewECYSm2uMZ831XZcDHFYKcoJinv7zCFV",
  vaults: [
    "8BgGzg1J4RAzeuPf4FWZ17KPw8jAApNx9od43qLohUCc",
    "CAMP3msRJABp3RbeXMdroikqSwdjjf8SkiD86UtbfwUN",
    "53vEdbcye8ASmTEs1L38LeoLxfKTBLKeXzwXiJHmfFdq",
    "7QEp2bcUEjMs5TAfhwpdyP2JWW2ndp1BizCzfzeCPx1d",
  ],
  schedule: "2ABEmaAumVDSNNgLehXA79PtRxb7JnNnTSX84gJitnY6",
  escrow: "9rGeAuzp7mdUHNGv6VJcHmo5otZz91R8vKXZzkXZik8B",
  beneficiary: "D3akzaMC8ygM1K6B8sKLxMHNkZehPUQyELpdPrEdQmy",
  beneficiaryAta: "6ZUrNVjkop1sZ3ixE7fgyqWkrbiDD3rfsFtbkQSLgD64",
};
const signatures = [
  "2SbjXHQEK29okyi5sDrdHR8qczsWHj61uzvW3UCz9RRvLZTLBiqYKhUCBcFJZKsoTFMQSTAJ9YAiDcG69upV5UxA",
  "5aW5iaAbGjE8j8eTaKv7ADiiZDRAgR6P7VHvkHSJDduK9AhCWxgdrcra7xekxwZU6HDWkneCxRUv9jkCXW25cUCZ",
  "4yRddU2absE8DVDZk9hp6cdFcSijLCvP4BPLGdYJvmBecWdF9niS53ydSHBMdAdNmMCcxuecLqS3WTR9H6A8gBF5",
  "3guWZdKaqcDHjN86UhTgq9NMqES31pRdfWto7KB9KGaqg6fKTPjBoJYzdDah5pfMmeBTgFkEoiurbjSfukUQGGiw",
  "62qfCCNW82SdcFmHpeVVsTryF6EsVHamQwzWkPajx13KdvZBYezTZoietTTNLw6vs4K7MGoi46Znt5U4Dmcsyxoc",
  "2JowckyUVvn3qE5kQVU7qwNxxvwDGEZECqtkdJysWJ6GiC8GsukGy9r89BEVbmaFUCymDTz2tAZ1Ru8SpNtjSdHx",
  "5Yhd1YVmifE3mdDxoxetUc1xP7PZnkFWVELd63ZyC69Tf5vFUh19mW2VcwxjnegfbeGSeWmgBHo4io6xYbMDwLRy",
  "2DvFjA43uRq99De2pdsgYhk38kGHUnPY1hjaHBx8GvG8K6cSC88zPsmVL24BG99BXkQwKFZeERDTxbW4HC16HYYF",
  "onSuKWPpM6jWnf8hxLoBYN1dfqxD8tYiM2QMqo3XrhmD91TicRWZi1HdAewgfg4MWXkzKWJDDLxoDtPRq6jnMVX",
  "pqzYypDHkd9DYzyHN59RBQaWXgkgDASRBhBhfj8Y5rFDEMcxkiPsoApiFbWJUWm23BvDUtxTXPdVhZCDdWeMjxM",
  "1odch3KZ6qW1mgMCLU7MCNPKcrLukWRjwdctS9npAWNXaMKQ3GL3D14koNF9RY6aYmh5m1S5UujKfGH2E5FGSPE",
  "33ncHNfG3ouZCkNGhfPidECGpKxQCkvmhJw8G9Lm253WGHHdGdJGShrNkNjmftsZ1NfsuQvyh1T6uAUnYr719jFs",
  "2Ytbja7rAokC5uf4D9Bam955NJogf7hRtaUisqqHBbdnvUT2idy6EB1hHXVtNuMdvrorXYvk4bNS5qDuWCrQV5yW",
  "SrCRFKY3y4znBG5NUdrqJ7zPob3QzZieupEkT6FC5zeRLYT6Dikq2aWv7BpNCweLJmW3f4zNVHKC74ZM7qEY4eK",
];
const p = await c.getAccountInfo(new PublicKey(a.program), "confirmed");
if (!p?.executable)
  throw new Error("Program account is missing or not executable");
const mint = await getMint(c, new PublicKey(a.mint), "confirmed");
const idl = JSON.parse(
  readFileSync("target/idl/vouchvault_token.json", "utf8"),
);
const reader = new Program(
  idl,
  new AnchorProvider(c, { publicKey: PublicKey.default }, {}),
);
const startup = await reader.account.startupConfig.fetch(
  new PublicKey(a.startup),
);
const schedule = await reader.account.vestingSchedule.fetch(
  new PublicKey(a.schedule),
);
const [balances, beneficiary, escrow] = await Promise.all([
  Promise.all(
    a.vaults.map(async (v) =>
      (await getAccount(c, new PublicKey(v), "confirmed")).amount.toString(),
    ),
  ),
  getAccount(c, new PublicKey(a.beneficiaryAta), "confirmed"),
  getAccount(c, new PublicKey(a.escrow), "confirmed"),
]);
const statuses = [];
for (let i = 0; i < signatures.length; i += 5) {
  const batch = await c.getSignatureStatuses(signatures.slice(i, i + 5), {
    searchTransactionHistory: true,
  });
  statuses.push(
    ...batch.value.map((s) => ({
      slot: s?.slot ?? null,
      error: s?.err ?? null,
      status: s?.confirmationStatus ?? null,
    })),
  );
}
if (statuses.some((s) => !s.status || s.error))
  throw new Error("One or more lifecycle signatures are missing or failed");
console.log(
  JSON.stringify(
    {
      genesis: await c.getGenesisHash(),
      programOwner: p.owner.toBase58(),
      programExecutable: p.executable,
      startupState: Object.keys(startup.state)[0],
      mint: {
        supply: mint.supply.toString(),
        decimals: mint.decimals,
        mintAuthority: mint.mintAuthority?.toBase58() ?? null,
        freezeAuthority: mint.freezeAuthority?.toBase58() ?? null,
      },
      vaultBalances: balances,
      beneficiary: a.beneficiary,
      beneficiaryTokenBalance: beneficiary.amount.toString(),
      schedule: {
        active: schedule.active,
        claimed: schedule.claimed.toString(),
        total: schedule.totalLocked.toString(),
      },
      escrowBalance: escrow.amount.toString(),
      signatures: statuses,
    },
    null,
    2,
  ),
);
