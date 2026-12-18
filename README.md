# Fastest Bulk IBAN Checksum Validator in Node

[![make.fun · u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/zichen1003/iban-validator-node/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/zichen1003/iban-validator-node/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)

Entry for the make.fun bounty
`u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9`.
Run with Node.js 22 as `node main.ts`. It reads the single file in
`$MAKEFUN_INPUT_DIR` (default `/input`) and writes the corresponding
`.out` file to `$MAKEFUN_OUTPUT_DIR` (default `/output`), one
`CC VALID` / `CC INVALID` / `XX INVALID` line per input line.

## Approach

- One pass over the input bytes; no string splitting, regex, or BigInt.
- A 256-entry byte table classifies each byte (digit, letter either case,
  space, LF, invalid) and gives its IBAN value.
- The first 4 non-space characters (country letters + check digits) are
  accumulated as a 6-digit head number; the remaining suffix is accumulated
  mod 97. The rearranged IBAN is `suffix * 10^6 + head`, and
  `10^6 mod 97 = 27`, so validity is `((suffix mod 97) * 27 + head) mod 97 == 1`
  together with the length (15–34) and pattern checks done on the way.
- The suffix is consumed two or four bytes at a time through a 65536-entry
  pair table packing each pair's non-space character count and its
  multiplier and value already reduced mod 97 (pairs may include spaces),
  so the running remainder stays below 97 and all arithmetic is small
  integers. Empty, one-byte, and spaces-only lines and a compact `CCdd`
  head are taken as fast paths before the general per-byte head loop.
- Once a line's answer is decided (bad character, letter in the check
  digits, too long, fewer than two leading letters), the rest of the line
  is skipped with the native `Buffer.indexOf`.
- Output is written into a preallocated buffer, grown only if a test of
  very short lines makes the output larger than the input.
