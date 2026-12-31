import * as T from "three";

// glTF 2.0 metallic-roughness presets for exterior finishes. Values are
// illustrative. The tint is supplied by the generator, in sRGB for hex input.
// Glass is a coated exterior pane with opaque backing. There is no interior.
export const finishes = Object.freeze({
  glass: { roughness: 0.085, metalness: 0 },
  wood: { roughness: 0.76, metalness: 0 },
  paintedWood: { roughness: 0.48, metalness: 0 },
  roof: { roughness: 0.81, metalness: 0 },
  metal: { roughness: 0.29, metalness: 0.95 },
  paintedMetal: { roughness: 0.36, metalness: 0.03 },
  stone: { roughness: 0.88, metalness: 0 },
  concrete: { roughness: 0.91, metalness: 0 },
  asphalt: { roughness: 0.96, metalness: 0 },
  paint: { roughness: 0.52, metalness: 0 },
  matte: { roughness: 0.85, metalness: 0 },
});

export function lotMaterial(kind, color = 0xffffff) {
  if (!Object.hasOwn(finishes, kind))
    throw new Error("Unknown lot finish " + kind);
  const material = new T.MeshStandardMaterial({
    color,
    side: T.DoubleSide,
    ...finishes[kind],
  });
  material.name = kind;
  return material;
}
