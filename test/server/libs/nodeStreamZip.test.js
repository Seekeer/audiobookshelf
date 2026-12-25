const { expect } = require('chai')
const crypto = require('crypto')
const os = require('os')
const Path = require('path')

const fs = require('../../../server/libs/fsExtra')
const archiver = require('../../../server/libs/archiver')
const StreamZip = require('../../../server/libs/nodeStreamZip')

describe('nodeStreamZip', function () {
  this.timeout(10000)

  const entryName = 'OEBPS/cover.png'
  const content = crypto.randomBytes(512 * 1024)
  let tempDir
  let zipPath

  async function createZip(store) {
    await new Promise((resolve, reject) => {
      const output = fs.createWriteStream(zipPath)
      const archive = archiver('zip', { store })
      output.on('close', resolve)
      archive.on('error', reject)
      archive.pipe(output)
      archive.append(content, { name: entryName })
      archive.finalize()
    })
  }

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(Path.join(os.tmpdir(), 'abs-zip-test-'))
    zipPath = Path.join(tempDir, 'book.epub')
  })

  afterEach(async () => {
    await fs.remove(tempDir)
  })

  for (const store of [false, true]) {
    describe(store ? 'stored entry' : 'deflated entry', () => {
      beforeEach(() => createZip(store))

      it('extracts the entry', async () => {
        const outputPath = Path.join(tempDir, 'cover.png')
        const zip = new StreamZip.async({ file: zipPath })
        await zip.extract(entryName, outputPath)
        await zip.close()

        expect((await fs.readFile(outputPath)).equals(content)).to.be.true
      })

      // An unhandled stream error exits the process, which mocha reports as a failure of the running test
      it('only rejects when the output file cannot be opened', async () => {
        const zip = new StreamZip.async({ file: zipPath })
        let error = null
        await zip.extract(entryName, Path.join(tempDir, 'missing', 'cover.png')).catch((err) => (error = err))
        await zip.close()
        await new Promise((resolve) => setTimeout(resolve, 200))

        expect(error?.code).to.equal('ENOENT')
      })
    })
  }
})
