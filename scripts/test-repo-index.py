#!/usr/bin/env python3
"""Offline regression fixtures for the MakeKit public metadata index."""
import importlib.util
from pathlib import Path
import unittest

spec=importlib.util.spec_from_file_location('makekit_repo_index',Path(__file__).with_name('build-repo-index.py'))
index=importlib.util.module_from_spec(spec)
spec.loader.exec_module(index)

class TestRepositoryIndex(unittest.TestCase):
    def setUp(self):
        self.fixture=dict(id=21001, html_url='https://github.com/example/well-maintained', visibility='public',
                          private=False, archived=False, fork=False, disabled=False, full_name='example/well-maintained',
                          description='An independent test fixture', license={'spdx_id':'MIT'}, stargazers_count=210,
                          topics=['testing-tools','javascript'], language='JavaScript', pushed_at='2026-01-12T13:15:20Z')

    def test_extracts_only_expected_fields_and_canonical_url(self):
        actual=index.simplify(self.fixture,'testing','testing-tools')
        self.assertEqual(set(actual),{
            'id','fullName','description','url','category','subcategory','language','stars','license','topics','pushedAt'})
        self.assertEqual(actual['subcategory'],'Testing Tools')
        self.assertEqual(actual['url'],self.fixture['html_url'])

    def test_excludes_unlicensed_or_wrong_scope(self):
        for metadata in [dict(private=True),dict(archived=True),dict(disabled=True),dict(fork=True),
                         dict(visibility='internal'),dict(license=None),dict(license={'spdx_id':'NOASSERTION'}),
                         dict(license={'spdx_id':'BUSL-1.1'}),dict(stargazers_count=10),dict(topics=['unrelated'])]:
            self.assertIsNone(index.simplify(self.fixture|metadata,'testing','testing-tools'),metadata)

    def test_forces_canonical_path_and_no_tracking(self):
        self.assertIsNone(index.simplify(self.fixture|{'html_url':'https://github.com/example/well-maintained?track=yes'},'testing','testing-tools'))
        self.assertIsNone(index.simplify(self.fixture|{'full_name':'example/../somewhere'},'testing','testing-tools'))

    def test_excludes_risky_project_metadata(self):
        for metadata in [dict(description='Offensive-security testing tools'),
                         dict(topics=['testing-tools','malware-analysis']),
                         dict(description='Firearm telemetry and ballistic tools')]:
            self.assertIsNone(index.simplify(self.fixture|metadata,'testing','testing-tools'),metadata)

    def test_sanitizes_control_chars_and_caps_output(self):
        r=index.simplify(self.fixture|{'description':'A\u202e\n'+'Q'*500},'testing','testing-tools')
        self.assertEqual(len(r['description']),220)
        self.assertNotIn('\u202e',r['description'])
        self.assertNotIn('\n',r['description'])

if __name__=='__main__':
    unittest.main()
