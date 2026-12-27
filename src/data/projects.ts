import type { Project } from '../types';

/*
 * Entries with a `body` get a detail page at /projects/<id>.
 * Entries without one are placeholders: their cards are not clickable.
 *
 * Each body section becomes a heading in the text and an item in the
 * page's side menu. The texts below are draft copy.
 */

export const projects: Project[] = [
  {
    id: 'nemesis',
    title: 'Nemesis',
    category: 'Finance',
    date: 'In progress',
    image: {
      src: '/images/nemesis_app_icon.webp',
      alt: 'The Nemesis app icon: a white six-armed asterisk on a black rounded square.',
      width: 3000,
      height: 1875,
    },
    body: [
      {
        heading: 'What it is',
        paragraphs: [
          'Nemesis is a native macOS app for managing my portfolio at Interactive Brokers. It shows the account live, holds my model portfolio, computes the rebalancing and sends the orders, and backtests models against the daily prices IBKR keeps for their instruments. It is written in Rust on GPUI, the UI framework of the Zed editor, and it looks and works like Zed: panes with tab bars, a command palette, everything reachable from the keyboard.',
          'The name comes from Nemesis, the Greek goddess who punishes hubris.',
        ],
      },
      {
        heading: 'Why I built it',
        paragraphs: [
          'Before Nemesis my portfolio lived in two places. The Google Sheets dashboard showed the numbers, fed by the Automated Portfolio Pipeline, and a Python notebook computed the rebalancing and placed the orders through IBKR’s API. The sheet was only as current as the last statement, and the notebook had to be run by hand each time.',
          'I wanted one window for all of it, with live data and the same rules I already trusted.',
        ],
      },
      {
        heading: 'What it does',
        paragraphs: [
          'The portfolio page holds three panes: Activity for the orders and trades, Rebalance for the drift against the targets, and Monitor for the positions and the model portfolio. A second page is the backtest, with the models and their settings on the left and the results on the right. Any pane can be zoomed to fill the window.',
        ],
        list: [
          'Live account: positions, net liquidation value, cash per currency, the day’s and the unrealized P&L. On start the last known state shows at once, until fresh data from IBKR replaces it. The app reconnects on its own after the gateway’s daily restart.',
          'Portfolio sheet: the model portfolio and the positions as a spreadsheet, with targets, asset classes, the regional split, costs, FX rates, and leverage and margin figures. Targets and other inputs are typed straight into the cells. The model can be exported and imported as JSON.',
          'Return and drawdowns since the account opened, time-weighted, so deposits and withdrawals do not count as gains or losses.',
          'Rebalancing with the 5/25 rule: a position is traded back to its target once it is 5 percentage points or 25 % of its target away from it, whichever comes first. A drift table shows each position against the limit it reaches first. Money paid in goes to the positions below target first, so a deposit usually needs no sell.',
          'Orders: limits from the live bid and ask, IBKR’s preview of commission and margin for each order, a check of all orders together before anything is placed, and currency conversions for foreign buys. Orders go out as limit, market or IBKR’s Adaptive algo, and every one is written to an audit log.',
          'Backtesting: models of instruments and weights, one per tab, simulated over the daily prices IBKR has for them. A run rebalances monthly, quarterly, yearly, by 5/25 or never, against an optional benchmark, with a starting capital, a run currency and trading costs. What the weights leave stays in cash, and negative cash is a loan; both earn or pay IBKR’s tiered interest, and a margin call sells pro rata. The results show performance and drawdowns, annual returns, correlation, and figures such as CAGR, volatility, Sharpe and Sortino, beta, tracking error and turnover. Prices and overnight rates are kept in a sealed local copy, so a run still works when the server is unreachable.',
          'Privacy and security: one keystroke hides every amount for screenshots. All local data is encrypted with Argon2id and XChaCha20-Poly1305 and opens only with a password or Touch ID, and the app locks together with the screen. Several users can live on one Mac, each with a vault and password of their own.',
        ],
      },
      {
        heading: 'Design',
        paragraphs: [
          'I drew both layouts by hand before writing their code: the portfolio page first, the backtest page later. Both pictures are only sketches, not screenshots of the app. The app follows them closely, though details changed on the way.',
        ],
        images: [
          {
            src: '/images/nemesis_ui_sketch.webp',
            alt: 'Hand-drawn sketch of the Nemesis window: the Activity and Rebalance panes with their tables on the left, and the Monitor pane on the right with key figure tiles, return and drawdown charts and a positions table.',
            width: 3000,
            height: 1875,
            invertOnLight: true,
          },
          {
            src: '/images/nemesis_backtest_sketch.webp',
            alt: 'Hand-drawn sketch of the Nemesis backtest page: MODELS with four tabs, a table and a note about creating tabs, above SETTINGS with its Run button on the left; RESULTS with its tabs on the right; and the Portfolio and Backtest tabs along the bottom.',
            width: 3000,
            height: 1875,
            invertOnLight: true,
          },
        ],
      },
      {
        heading: 'How it is built',
        paragraphs: [
          'The app only connects. IB Gateway runs on a server, together with small Python services that collect the account history from IBKR’s Flex Web Service, the daily prices of the instruments and the overnight rates of the central banks into SQLite. The app reads them and does the computing itself.',
          'The rebalancing is a port of my Python script to Rust. A golden test runs the Python on the same account data and checks that the Rust plans match it exactly, so the app trades the way the notebook did.',
          'The backtest is not a port of my old Python framework, which I kept only as a reference; it follows the rules as I wrote them down, and every example in its tests was recomputed by a separate simulation, with property tests over the rules that hold for every input.',
          'The code is split into ten Rust crates with clear jobs: the rebalancing, the backtest engine and the portfolio figures are pure logic without any I/O, the broker crate talks to IBKR, the vault crate encrypts, and only the app crate knows about the UI. One script gates every commit: formatting, Clippy in pedantic mode with warnings as errors, and every test. The code carries no comments; tests named after the fact they check document what it does.',
          'Nemesis is built entirely by agentic coding. I set the goal, the rules and the design; the code, the tests and the docs come from coding agents running on models through different APIs. They work from skills, the project’s own written knowledge of every part of the app, and a hook refuses an edit until the agent has loaded the skills the file needs. Agents with their own roles review the work as well, among them a quantitative analyst who recomputes the backtest mathematics independently. A second hook lets no commit through until the check script has passed.',
        ],
      },
      {
        heading: 'Where it stands',
        paragraphs: [
          'Nemesis shows the live account and runs backtests, but for now it sends orders only to the paper account, and the live connection is read-only. Live trading comes once execution has held up on paper with partial fills, rejected orders and a dropped connection.',
          'Next are dividends and fees across the full history, then a deeper analysis of the portfolio: money-weighted returns, risk and the contribution of each position. On the trading side come an order ticket, watchlists and notifications.',
        ],
      },
    ],
  },
  {
    id: 'automated-portfolio-pipeline',
    title: 'Automated Portfolio Pipeline',
    category: 'Automation',
    date: '2026-07-10',
    image: {
      src: '/images/automated_portfolio_pipeline.webp',
      alt: 'Google Apps Script editor showing the getData function of the Automated Portfolio Pipeline.',
      width: 3000,
      height: 1872,
    },
    body: [
      {
        heading: 'Why I built it',
        paragraphs: [
          'I keep a Google Sheets dashboard for my portfolio: number of shares per position, average cost, fees, dividends, realised gains. For a long time I filled it by hand. After every trade I opened the broker statement, found the right numbers and copied them over one by one. It was tedious, easy to get wrong, and the kind of chore that gets postponed until the sheet is out of date.',
          'The goal was a workflow where none of that copying is left to me. The trades happen at the broker, and the dashboard updates itself.',
        ],
      },
      {
        heading: 'What it does',
        paragraphs: [
          'A Google Apps Script that pulls my Interactive Brokers activity into the dashboard without me touching it. It requests a Flex Query statement, waits for the report to be generated, retries on the transient error codes the API is known for, and only then parses the XML.',
          'Broker exports change column order and labels over time, so the script locates header rows and columns by label instead of by position. The raw statement is dumped to a separate sheet for auditing, and only the cleaned rows are written into the dashboard.',
        ],
      },
      {
        heading: 'How I built it',
        paragraphs: [
          'I am not fluent in JavaScript, and I did not pretend to be. I designed and tested the whole solution in Python first, where I could reason about the steps comfortably: fetching the statement, handling the retries, normalising the columns. Once the logic was right, I translated it into JavaScript for Apps Script, since that is what runs inside Google Sheets.',
          'AI helped me throughout, both with the translation and with the parts of Apps Script I had never touched. I treated it as a pair programmer, not an autopilot: every function was read, run against real statements and adjusted until I understood why it worked.',
        ],
      },
      {
        heading: 'Outcome',
        paragraphs: [
          'A small project, but it removed a recurring manual task, and the dashboard is now trustworthy because no number in it was typed by hand.',
        ],
      },
    ],
  },
  {
    id: 'placeholder-2',
    title: 'Coming Soon...',
    category: 'Database',
    date: 'TBA',
    color: '#2a2a2a',
  },
];
