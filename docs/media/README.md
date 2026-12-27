# README artwork

`readme/` holds the images in the main README, in light and dark, for wide and narrow screens. They are built from the bstack artwork, not edited by hand. From a clone of [bstack-tools/.github](https://github.com/bstack-tools/.github):

```sh
python3 scripts/build_assets.py --all PATH_TO_THIS_REPO
python3 scripts/build_demo.py PATH_TO_THIS_REPO
```

`demo-*.svg` is a recorded run with Claude Code on a small demo project, shortened. How that run was done is in [which agents ALL works with](../integrations.md). People who turn motion off see `still-*.webp` instead.
