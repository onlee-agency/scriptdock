# Where each marker prints after the 2.0 upgrade

`check-upgrade.sh` compares the 2.0 order on each page with these files.
Every difference from 1.0.0 is one the changelog describes:

- **Header & Footer first and last** ("Header & Footer code now always prints
  first…"): `global-head` moves to the top of the head, `global-body` to the
  top of body open, `global-foot` to the very end.
- **Page code priorities** ("page code prints at new priorities…"). At the
  same priority, page code prints first, in 1.0.0 and in 2.0, because it is
  hooked before snippets are.
  - `page-head` (and the old CSS, `page-css`, now at the start of Head) moves
    from 12 to 50, after `snip-head-12` (the tie: it used to follow page code)
    and `snip-head-20`.
  - `page-foot` moves from 12 to 21, after `snip-foot-15` and after
    `file-js`, a JavaScript snippet served as a file, which WordPress prints
    with its footer scripts at 20. `page-js`, now at the end of Footer, stays
    at 21.
  - Content code moves from 21 to 10. The old after-content code
    (`page-after`) now prints before `snip-after`; the old before-content
    code is a snippet at 10 (`page-before`), after `snip-before`.
- Nothing else moves. Per-page turn-offs (`upgrade-b` leaves out
  `snip-foot-10`; `upgrade-c` has everything off) are unchanged.
  `upgrade-d` has body code only, and nothing sits between its old and new
  priority, so only the Header & Footer moves apply to it; the page code
  order notice leaves it out.
