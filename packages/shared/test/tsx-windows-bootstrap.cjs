// tsx derives its temporary directory from geteuid(), falling back to
// os.userInfo() on Windows. Some restricted Windows runners cannot query the
// account and throw ENOMEM; tsx only needs a stable path suffix here.
if (process.platform === 'win32' && typeof process.geteuid !== 'function') {
  process.geteuid = () => 0;
}
