# Unified Address protocol fixtures

`unified-addresses.json` contains seven public address vectors selected from the
Zcash project's [Unified Address vectors](https://github.com/zcash/zcash-test-vectors/blob/113b3914c79dfe7eb68cb754cd7fea20b75e2e61/test-vectors/json/unified_address.json).
The source is pinned to commit `113b3914c79dfe7eb68cb754cd7fea20b75e2e61`.
`vectorIndex` is zero-based after the two header rows. Address strings are copied
unchanged; receiver labels and lengths are derived from those rows. Root seeds,
keys, and account derivation data are omitted.

The source is dual-licensed under MIT or Apache-2.0. These selected vectors are
used under its [MIT license](LICENSE-MIT), reproduced with the upstream copyright
notice. This license applies to the upstream fixture material only; it does not
select a license for the adapter repository.

Tests cover session approval, restoration, address queries, account events, and
recipient forwarding using the complete addresses. Receiver labels come from
the upstream vectors. Wallet-side address decoding, checksum verification,
ownership checks, and broadcasting require wallet integration tests.
