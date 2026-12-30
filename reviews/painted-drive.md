# 155 Painted Rock Ct driveway

Builder check · 30 December 2026 · [Lot 17 dossier](../dossiers/096-630-017-000.md) · Placer 096-630-017-000

## What was missing

The three closer models reached both garage doors, but their turning arc stopped near the exterior stairs at N 1057. The far model omitted the entire drive and footpath at 1,400 m. The old level 2 mesh also dipped about 17 mm below rendered ground near E 1602.83 N 1042.82.

## Evidence and fit

The 12 August 2024 USDA NAIP tile `m_3912055_nw_10_060_20240812` shows a pale western margin, curved lawn edge and pavement north of the stairs. At N 1041.7 the nearly neutral visible strip spans roughly E 1604.2–1608.4. At N 1051.3 it spans E 1602.4–1610.8 before roof shadow. At N 1065.1 a gray strip remains near E 1609–1612. These are approximate ranges from 60 cm imagery.

Shadow obscures the eastern edge. At N 1062 the direct LiDAR returns rise gradually from local Z 76.56 near E 1606 to Z 76.67 near E 1612, continuing the apron slope. The model interpolates across this shadow to the west-facing doors and follows the low-gradient ground north of the stairs. Surface extent under shadow, asphalt tone, wear and pale edging remain estimates. No raised curb or new access is inferred.

## Isolated build checks

- Loaded all four private GLBs into the same overhead viewer pose and inspected the close front view. The drive, diagonal walk and entry landing remain present at each level. Actual far zoom may resolve few pixels across the drive.
- Probed the rendered court at N 1031.4 and the walk start at E 1616.3 N 1032.64. Both overlap their approaches. At each level, 31 vertical rays per door across the fitted 2.91 m width hit the driveway, including the projected positions of the doors omitted from level 3.
- Sampled each exported driveway and walk triangle at 10 subdivisions per edge using the viewer's terrain interpolation. Of 449,064 samples, none fell below ground. Minimum sampled clearances by level were 38, 29, 17 and 6 mm. These offsets prevent visual clipping and do not measure pavement thickness.
- Rebuild check with `node scripts/lots.mjs 096-630-017-000 --check`. Publication and independent review remain with the lead.
