# ORDS camo Small preorder
Review-only overlay for the verified production baseline, Netlify deploy `6b09fed7be9e5a7d878d1189`. Production is a locked manual deploy and GitHub main predates the current shop. Do not deploy or merge this branch as a replacement for the live website.

- `public/` contains the updated reservation page and its client script.
- `netlify/` contains the two existing edge routes with their updated shared handler.
- Run `node --test release/camo-small/test.mjs` from the repository root.

After approval, apply this overlay to the complete current Netlify deploy and retain all unrelated assets, routing, the original Forms integration, receipt function and inventory store. Verify the live deploy ID has not drifted, retain the same form name and fields, and test the Small request in isolation (no production submissions or emails). Small is a supplier preorder request, independent of existing M/L/XL inventory claims. Timing is confirmed before payment. No change to the $75 price, first-come priority, or other sizes.
