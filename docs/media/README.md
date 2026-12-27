# README artwork

`readme/` holds the images in the main README, in light and dark, for wide and narrow screens. They are drawn by the scripts in `build/`, not edited by hand.

The character is the **ALLephant**: a clay elephant that ties a knot in its trunk to remember a lesson. Only the elephant is clay. Everything around it is flat colour and clean type: marigold `#FFB73F`, ink `#241A2E`, violet `#5B2BD9`, peach `#FFC6AD` and lilac `#D2C3FF`, set in Bricolage Grotesque.

```sh
pip install playwright pillow fonttools
python3 docs/media/build/build.py    # hero, steps, habits and the small elephant
python3 docs/media/build/demo.py     # the animated demo and its stills
```

Both need Google Chrome, and a connection for the fonts. The elephant’s poses are ready in `build/poses/`. To change one, edit `build/elephant.py` and render it with Python 3.11 and `pip install bpy`, then save the picture there as WebP.

`demo-*.svg` is a recorded run with Claude Code on a small demo project, shortened. How that run was done is in [which agents ALL works with](../integrations.md). People who turn motion off see `still-*.webp` instead.
