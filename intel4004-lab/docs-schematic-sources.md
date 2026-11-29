# MCS-4 schematic SVG assets: sources and accuracy

## Included files

The application ships four vector schematics in `public/schematics/vector/`:

- `intel-4001-schematic.svg`
- `intel-4002-schematic.svg`
- `intel-4003-schematic.svg`
- `intel-4004-schematic.svg`

They were created from the four MCS-4 analyzer BMP files supplied with this project. The SVG files are bundled directly in the application; no generator, analyzer ZIP, BMP, GIF, downloader, or first-run network access is needed to view them.

## What the SVG geometry represents

The SVGs preserve the source bitmap's black-pixel geometry using editable native SVG elements. Long horizontal and vertical runs are represented with line elements; other pixel regions are represented with rectangle elements. There is no embedded image. Each document has a `viewBox` matching the source bitmap dimensions and records descriptive metadata about its source and conversion.

The line/rectangle mapping is geometric. It does not mean the software has identified each transistor, gate, capacitor, resistor, electrical terminal, or net semantically. In particular, a square-looking pixel region must not be assumed to be a transistor or junction solely from its SVG element type. The output is suitable for lossless visual inspection, deep zoom, and geometric editing, but is not an electrically connected CAD design.

The delivered source set was rendered and compared with the corresponding uploaded BMP pixel masks. The reported comparison for each chip was an exact black-pixel mask match (IoU 1.0 / zero mask XOR). That verifies visual pixel coverage at the source resolution; it does not verify electrical connectivity, transistor identities, or the historical accuracy of the upstream source drawing itself.

## Source references and provenance

Primary research reference:

- https://www.4004.com/research/mcs4/
- https://www.4004.com/downloads/

Published historical schematic GIF references:

- 4001: https://www.4004.com/2009/i4001-schematic.gif
- 4002: https://www.4004.com/2009/i4002-schematic.gif
- 4003: https://www.4004.com/2009/i4003-schematic.gif
- 4004: https://www.4004.com/2009/i4004-schematic.gif

Analyzer archive reference:

- https://www.4004.com/assets/i400x_analyzer_20210324.zip

The analyzer package includes per-chip schematic BMPs and signal-anchor text files. The four BMPs used for this bundled SVG set were provided in the conversation and processed as local input assets.

## Historical accuracy notes

The 4001 schematic is a reconstruction traced from chip photomicrographs because the image quality was not suitable for automatic mask extraction. The 4002 and 4003 schematics are research-project reconstructions based on mask proof/artwork material. The 4004 drawing has documented revision and representation differences relative to the mask layout; the source discusses bootstrap-load abstraction and differences in transistor/capacitor counts. Consult the research page and Intel MCS-4 manual for the upstream descriptions and limitations.

These SVGs do not remove those upstream limitations. They vectorize the supplied analyzer bitmap faithfully; they do not turn a reconstructed historical drawing into an original Intel CAD source.

## Attribution and reuse

The MCS-4 research material is credited to the 4004.com research project and its contributors. The project describes its works as generally available under Creative Commons Attribution-NonCommercial-ShareAlike 3.0 unless otherwise noted:

- https://creativecommons.org/licenses/by-nc-sa/3.0/

Check the upstream page and individual file notices before redistribution or commercial use. Intel manual scans are separately marked as Intel-copyrighted material.
