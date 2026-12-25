const { expect } = require('chai')
const http = require('http')
const os = require('os')
const Path = require('path')
const sinon = require('sinon')

const fs = require('../../../server/libs/fsExtra')
const Logger = require('../../../server/Logger')
const { downloadFile } = require('../../../server/utils/fileUtils')

describe('downloadFile', () => {
  let tempDir
  let filepath
  let server
  let originalDisableSsrfRequestFilter

  async function startServer(handler) {
    server = http.createServer(handler)
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    return `http://127.0.0.1:${server.address().port}/episode.mp3`
  }

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(Path.join(os.tmpdir(), 'abs-download-test-'))
    filepath = Path.join(tempDir, 'episode.mp3')
    originalDisableSsrfRequestFilter = global.DisableSsrfRequestFilter
    global.DisableSsrfRequestFilter = () => true
    sinon.stub(Logger, 'debug')
    sinon.stub(Logger, 'error')
  })

  afterEach(async () => {
    sinon.restore()
    global.DisableSsrfRequestFilter = originalDisableSsrfRequestFilter
    server?.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
    await fs.remove(tempDir)
  })

  it('writes the file', async () => {
    const url = await startServer((req, res) => res.end('audio'))
    await downloadFile(url, filepath)
    expect(await fs.readFile(filepath, 'utf8')).to.equal('audio')
  })

  it('rejects and removes the partial file when the connection is lost', async () => {
    const url = await startServer((req, res) => {
      res.writeHead(200, { 'Content-Length': 1000000 })
      res.write(Buffer.alloc(1000))
      setTimeout(() => res.destroy(), 50)
    })

    let error = null
    await downloadFile(url, filepath).catch((err) => (error = err))

    expect(error).to.be.an('error')
    expect(await fs.pathExists(filepath)).to.be.false
  })
})
