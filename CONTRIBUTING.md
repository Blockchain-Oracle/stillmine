# Changing something in Stillmine

1. **Start it:** `pnpm install`, then `pnpm start`. No account and no key needed. [How to run](README.md#how-to-run)
2. **Read [the rules](AGENTS.md#rules-when-you-change-it).** They're short, and most of them are about money.
3. **Check it yourself:** `pnpm check` runs what GitHub runs. In the contracts it's `stellar contract build && cargo test -p tests`.
4. **Open a pull request.** Say what a person can do now that they couldn't before, or what no longer goes wrong.

A change gets to `main` when the check called **passed** is green. It stands for all of these:

| | What it looks at |
|---|---|
| **code** | Style, every sentence in six languages, types, and that no secret is in it |
| **tests** | Every test, and that they still reach as much of the code as before |
| **builds** | Everything that ships, and that no surface grew past its limit |
| **contracts** | Built from the code here, and the result has to be byte for byte what runs on Stellar. Then their tests |
| **record** | Every transaction the README links to, asked of Stellar again |
| **images** | The three containers, started and asked something |

Beside them [**review**](.github/workflows/review.yml) follows what comes in from outside through the code to where it could do harm.

A new package has to be at least two weeks old, so that a stolen one is found before it gets here, and none may run a script while it’s installed: [`pnpm-workspace.yaml`](pnpm-workspace.yaml).

After that GitHub makes the extension and the phone apps again, if something in them changed, and puts them under [Releases](https://github.com/Blockchain-Oracle/stillmine/releases/latest).

**Something about money or keys that isn't right?** Please don't open an issue with the way to do it. Write only that you found something, and we'll ask you.
