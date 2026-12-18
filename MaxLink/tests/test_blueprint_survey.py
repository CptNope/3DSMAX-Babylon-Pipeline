"""Blueprint camera coverage and safe, serialized calls to Blender."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

from blueprint.survey import main, survey


class BlueprintSurvey(unittest.TestCase):
    def setUp(self):
        names = ['Garden approach', 'Covered porch', 'Living room', 'Kitchen and dining',
                 'Family room', 'Stair hall', 'Primary bedroom', 'Sink nook', 'Rear elevation',
                 'Site overview', 'Front elevation', 'Primary bath', 'Guest bedroom']
        views = [dict(name=n, mode='orbit' if i in (0, 8, 9, 10) else 'walk')
                 for i, n in enumerate(names)]
        self.model = dict(showcase='blueprint', review=dict(views=views),
                          translation=dict(cameras=[{} for _ in names]))

    def test_shots(self):
        frames = list(survey(self.model))
        self.assertEqual([i for i, *_ in frames], list(range(13)) + [9])
        self.assertEqual([i for i, _, _, night in frames if night], [0, 1, 8, 10, 9])
        self.assertEqual([iso for _, _, iso, _ in frames],
                         [200, 260, 260, 260, 260, 260, 260, 260, 200, 200, 200, 260, 260, 200])
        self.assertEqual(len({name for _, name, *_ in frames}), 14)
        self.model['translation']['cameras'].pop()
        with self.assertRaises(ValueError):
            list(survey(self.model))

    def test_batch(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / 'model.json').write_text(json.dumps(self.model), encoding='utf8')
            dst = root / 'renders'
            argv = ['survey.py', folder, str(dst), '--gpu', '--site-only', '--architectural']

            def render(command, check):
                self.assertTrue(check)
                path = Path(command[command.index('--') + 2])
                self.assertFalse(path.exists())
                path.write_bytes(b'frame')

            with patch.object(sys, 'argv', argv), patch('blueprint.survey.subprocess.run', side_effect=render) as run:
                main()
                self.assertEqual(run.call_count, 14)
                for call in run.call_args_list:
                    self.assertIn('--gpu', call.args[0])
                    self.assertIn('--site-only', call.args[0])
                    self.assertIn('--architectural', call.args[0])
                self.assertEqual(len(list(dst.glob('*.png'))), 14)
                with self.assertRaises(SystemExit), patch('sys.stderr'):
                    main()
                self.assertEqual(run.call_count, 14)
