# Physics diagrams in Scorpio

Existing `dg` blocks pick up the print treatment when rendered. Keep the source focused on physics. An author supplies geometry, labels and the quantities students are allowed to see. The renderer chooses the ink.

## Draw a cart

```dg
scene
incline R 0,0 20 5
cart C on=R t=.5 w=1.5 h=.7 "0.25 kg"
```

Here the cart sits halfway along a 20° incline. Its wheels touch the track. It takes the same anchors as a block, so a label, rope or force can refer to the same body. Use `block` for a sliding crate. The renderer never guesses which object or forces to draw from the question text.

## Choose a surface

- Use `<Diagram source={source} exportable={false} />` for a question. The enlarged view shows the same information. For optics, use the existing `setup` option when students must construct the rays themselves.
- Use `guided` for the primary illustration in a lesson. The walkthrough follows the parts actually drawn for rays, forces, pressure–volume paths and energy transitions. Other figures still get the title and enlarged view. Export access is a separate choice.
- For a thumbnail that embeds SVG directly, check `result.ok` and `isSafeSvg(result.svg)`, then call `scopeDiagram(result.svg, id)` with a distinct, stable ID per instance. Export from the original SVG so every downloaded file contains its own definitions.

## Extend the renderer

Keep numeric models, scale, anchors and text equivalents independent of paint. Use the helpers in `src/lib/diagram/solid.ts` for physical objects. The shared SVG wrapper includes only the patterns a drawing uses. Use `ink("light")`, `ink("medium")` or `ink("dense")` for materials and `ink("accent")` for an already meaningful shaded region. Keep motion points, axes, vectors, level lines and labels clear. Avoid adding shaded regions that could imply a physical quantity.

Add a case to `tools/diagram-gallery.cjs` and check both themes. The gallery displays the source and warnings alongside each example. Include tests for geometry, readability, export and visibility of solution information.

```sh
node tools/diagram-gallery.cjs --out /tmp/scorpio-diagrams.html
node_modules/.bin/jest --runInBand diagram topic-guide
```
