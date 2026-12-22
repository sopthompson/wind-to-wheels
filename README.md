# Wind to Wheels

A public introduction to where energy is lost between an offshore wind turbine and the wheels of an electric car.

Site: https://sopthompson.github.io/wind-to-wheels/

The chain is one real example: the London Array wind farm, the British grid and a Tesla Model 3.
The page is a working draft and has not been peer reviewed. A technical paper with the methods,
sources and uncertainty analysis is in preparation.

## Files

- `index.html`: the page. It has no build step.
- `schematics.js`: the animated drawing at each stop. The wind-driven ones read their losses from `data.json`.
- `data.json`: the component losses that the page draws. It is generated from the project's model.
