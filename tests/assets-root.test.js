import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { paths, resolveHeavyPath } = await import('../src/config.js');
const { localTtsPaths, localTtsStatus } = await import('../src/local-tts.js');
const { rvcPaths, listRvcModels } = await import('../src/rvc.js');
const { providerInfo } = await import('../src/qq-provider.js');

const origAssetsRoot = process.env.BIZHI_ASSETS_ROOT;

test.after(() => {
  if (origAssetsRoot === undefined) delete process.env.BIZHI_ASSETS_ROOT;
  else process.env.BIZHI_ASSETS_ROOT = origAssetsRoot;
});

test('BIZHI_ASSETS_ROOT 外部重资产目录回退：本地不存在时自动指向外部目录', () => {
  const ext = fs.mkdtempSync(path.join(os.tmpdir(), 'bizhi-ext-assets-'));
  try {
    fs.mkdirSync(path.join(ext, 'voice', 'matcha'), { recursive: true });
    for (const f of ['model-steps-3.onnx', 'vocos-22khz-univ.onnx', 'lexicon.txt', 'tokens.txt', 'dict', 'date.fst', 'number.fst', 'phone.fst']) {
      fs.writeFileSync(path.join(ext, 'voice', 'matcha', f), 'stub', 'utf8');
    }
    fs.mkdirSync(path.join(ext, 'voice', 'rvc', 'models', 'v1'), { recursive: true });
    const pth = path.join(ext, 'voice', 'rvc', 'models', 'v1', 'm.pth');
    fs.writeFileSync(pth, Buffer.alloc(1024 * 1024 + 16, 1));
    fs.writeFileSync(path.join(ext, 'voice', 'rvc', 'models', 'manifest.json'), JSON.stringify({
      entries: [{ id: 'v1', title: '测试外部音色', family: '女声', pth: 'voice/rvc/models/v1/m.pth' }],
    }), 'utf8');
    fs.mkdirSync(path.join(ext, 'napcat'), { recursive: true });
    fs.writeFileSync(path.join(ext, 'napcat', 'napcat.mjs'), '// stub', 'utf8');

    process.env.BIZHI_ASSETS_ROOT = ext;
    assert.equal(paths.assetsRoot, ext);
    assert.equal(resolveHeavyPath('voice', 'matcha'), path.join(ext, 'voice', 'matcha'));
    assert.equal(localTtsPaths().dir, path.join(ext, 'voice', 'matcha'));
    assert.equal(localTtsStatus().installed, true);

    const rp = rvcPaths();
    assert.equal(rp.assetRoot, ext);
    assert.equal(rp.worker, path.join(paths.root, 'src', 'rvc-infer.py'));
    const models = listRvcModels();
    assert.equal(models.length, 1);
    assert.equal(models[0].available, true);

    const prov = providerInfo();
    assert.equal(prov.dir, path.join(ext, 'napcat'));
    assert.equal(prov.installed, true);
  } finally {
    if (origAssetsRoot === undefined) delete process.env.BIZHI_ASSETS_ROOT;
    else process.env.BIZHI_ASSETS_ROOT = origAssetsRoot;
    fs.rmSync(ext, { recursive: true, force: true });
  }
});
