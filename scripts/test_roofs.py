"""Independent profiles for roof model selection and envelope validation."""

import unittest
from unittest.mock import patch

import numpy as np
import shapely as sh
from roof_fit import fit, pieces


class Samples:
    def __init__(self, height):
        self.y, self.x = np.mgrid[-12:12:0.5, -7:7:0.5] + 0.25
        self.z = height(self.x, self.y)
        # Fixed simulated holes and high outliers across every profile.
        rng = np.random.default_rng(13)
        self.z[rng.random(self.z.shape) < 0.12] = np.inf
        self.z[rng.random(self.z.shape) < 0.03] += 11

    def crop(self, plan):
        return self.x, self.y, self.z


class RoofTests(unittest.TestCase):
    def check(self, profile, family):
        plan = sh.box(-7, -12, 7, 12)
        with patch("roof_fit.grade", lambda x, y: np.zeros_like(x)):
            report, _, _, ring, planes = fit(Samples(profile), plan, 42)
        self.assertEqual(report["method"], family)
        vertices = pieces(ring, planes)
        self.assertTrue(np.isfinite(vertices).all())
        if family != "outline":
            self.assertLess(report["medianError"], 0.02)

    def test_two_faces(self):
        self.check(lambda x, y: 9 - 0.6 * abs(x), "gable")

    def test_four_faces(self):
        self.check(lambda x, y: 9 - 0.6 * np.maximum(abs(x), abs(y) - 5), "hip")

    def test_single_slope(self):
        self.check(lambda x, y: 7 + 0.34 * x, "shed")

    def test_level(self):
        self.check(lambda x, y: x * 0 + 6, "level")

    def test_no_support(self):
        self.check(lambda x, y: np.full_like(x, np.inf), "outline")


if __name__ == "__main__":
    unittest.main()
