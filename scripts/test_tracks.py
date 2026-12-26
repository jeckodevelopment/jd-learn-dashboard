import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import sync_tracks as s

ROOT = Path(__file__).resolve().parents[1]


class ReleaseTracksTest(unittest.TestCase):
    def setUp(self):
        self.snapshot = json.loads((ROOT / 'data/release-1.1.0.json').read_text())
        self.requirements = self.snapshot['requirements']
        self.tests = self.snapshot['tests']
        self.units = self.snapshot['units']
        self.plan = {'schema':1, 'version':s.VERSION, 'ref':s.NEXT_REF,
                     'milestone':self.snapshot['milestone'], 'development_authorized':self.snapshot['developmentAuthorized'],
                     'ordered_units':self.units}

    def test_seed_validates_real_catalog_and_ordered_units(self):
        self.assertEqual(s.validate_plan(self.plan,self.requirements,self.tests),self.units)
        self.assertEqual(self.snapshot['counts'],s.summarizes(self.requirements,self.tests,self.units))
        self.assertGreater(len(self.requirements),0)
        self.assertGreater(len(self.tests),0)

    def test_rejects_duplicate_and_unmapped_references(self):
        with self.assertRaisesRegex(RuntimeError,'duplicate'):
            s.validate_plan(self.plan,self.requirements+[self.requirements[0]],self.tests)
        row=dict(self.requirements[0],tests=['MISSING'])
        with self.assertRaisesRegex(RuntimeError,'Unmapped'):
            s.validate_plan(self.plan,[row]+self.requirements[1:],self.tests)
        self.plan['ordered_units']=[self.units[-1]]+self.units[:-1]
        with self.assertRaisesRegex(RuntimeError,'Invalid ordered unit'):
            s.validate_plan(self.plan,self.requirements,self.tests)

    def test_stable_and_next_are_different_canonical_tracks(self):
        stable=json.loads((ROOT/'data/snapshot.json').read_text())
        self.assertEqual(stable['developmentProgress'],100)
        self.assertEqual(stable['manualAcceptance']['requirements_passed'],234)
        self.assertNotEqual(stable['sourceCommit'],self.snapshot['sourceCommit'])
        maintain=json.loads((ROOT/'data/maintenance-1.0.x.json').read_text())
        self.assertEqual(maintain['ref'],s.MAINT_REF)
        self.assertEqual(maintain['baselineCommit'],stable['sourceCommit'])
        self.assertEqual(self.snapshot['ref'],s.NEXT_REF)
        self.assertTrue(all(p['base']==s.NEXT_REF for p in self.snapshot['prs']))

    def test_optional_requirements_not_in_mandatory_denominator(self):
        counts=s.summarizes(self.requirements,self.tests,self.units)
        self.assertEqual(counts['required']['total']+counts['optional']['total'],len(self.requirements))
        self.assertEqual(counts['required']['total'],sum(r['priority']=='P0' for r in self.requirements))
        self.assertEqual(counts['units']['integrated'],sum(u['observedStatus']=='integrata' for u in self.units))
        # A merged planning-only PR is not a performed unit or an accepted requirement.
        if not self.snapshot['developmentAuthorized']:
            self.assertEqual(counts['required']['accepted'],0)

    def test_failed_track_never_overwrites_last_valid_data(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/'release-1.1.0.json'
            path.write_text('{"sourceCommit":"last good"}')
            with patch.object(s,'next_snapshot',side_effect=RuntimeError('test failure')):
                self.assertFalse(s.refresh('release-1.1.0',Path(d)))
            self.assertEqual(json.loads(path.read_text())['sourceCommit'],'last good')
            status=json.loads((Path(d)/'release-1.1.0-status.json').read_text())
            self.assertEqual(status['state'],'failed')
            self.assertEqual(status['sourceCommit'],'last good')


if __name__=='__main__':
    unittest.main()
