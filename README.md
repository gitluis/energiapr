# EnergíaPR

Understand your Puerto Rico electricity bill: how much power you use, how the price changed, and whether your meter was really read or the bill was estimated.

**[mienergiapr.com](https://mienergiapr.com)** · English | Español

## What you'll see

- **Home**: last month's use and charges, compared with the month before and the same month last year, plus flags for estimated bills, missing months, the fuel charge's share and rate changes.
- **Consumption**: kWh per month and per day, your highest and lowest months, the trend, the summer AC season and a typical Puerto Rico home for comparison.
- **Readings**: which bills were read and which were estimated, the catch-up bill that follows an estimate, and whether that cost you anything.
- **Costs**: where the money on each bill goes, piece by piece, what changed with the latest rate change, and what each charge is and why it can be charged.
- **Fuel Check**: whether the fuel charge on your bills follows oil and gas prices, what the fuel would cost at market prices, and what that comparison can and can't prove.

## Try it

Open the site, or `index.html` in a browser, and choose **Try with example bills** or **Add bills** with a LUMA bill PDF. Your bills never leave your browser: no server, no account, nothing uploaded.

## Repository

- `index.html`, `js/`: the app (vanilla JS, no build step)
- `samples/`: synthetic example bills
- `tools/`: checks and maintainer scripts

To contribute, see [CONTRIBUTING.md](CONTRIBUTING.md). For the architecture, see [CLAUDE.md](CLAUDE.md).

## Docs

- [DESIGN.md](docs/DESIGN.md): what each page shows and how the app reasons about a bill
- [VISUAL-DESIGN.md](docs/VISUAL-DESIGN.md): colours, type, components and screen layouts
- [BILL-FORMATS.md](docs/BILL-FORMATS.md): supported utility profiles, with public tariff rates only
- [OPEN-QUESTIONS.md](docs/OPEN-QUESTIONS.md): the owner's decisions, dated, and what is still open

## License

Copyright (c) 2026 Luis Rivera. All rights reserved. See [LICENSE](LICENSE).

Not affiliated with any utility, generator or regulator.
