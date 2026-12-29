// A pending Promise alone cannot keep Node alive. An unfinished asynchronous
// suite must not count as a successful child process.
module.exports = function finish(job) {
  const unfinished = () => { console.error('Suite exited before completion'); process.exitCode = 1 }
  process.once('beforeExit', unfinished)
  job.then(() => process.off('beforeExit', unfinished), error => {
    process.off('beforeExit', unfinished)
    console.error(error)
    process.exitCode = 1
  })
}
