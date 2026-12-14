# Cart day sales import

## Sources
- docs/research-cart-day-score.md (decisions 2026-12-14)

## Notes
The Cart Day Score uses past sales. Oriana exports one row per cart day from her point of sale or spreadsheet and uploads it on the Social Studio (super_admin only). Format: examples/sales-import-template.csv with columns date (YYYY-MM-DD), total_sales (dollars), orders. Rows land in the Supabase table sales_days, readable only by super_admin. Never commit real sales numbers: the GitHub repo is public.

Quinn reviews the score weights after 8 weeks of sales history by comparing each day's score with its actual sales, and suggests better event points.
