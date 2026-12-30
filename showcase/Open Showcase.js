// Opens Stremio with the Showcase look. Started by the "Stremio Showcase" shortcut.
var shell = new ActiveXObject('WScript.Shell');
var files = new ActiveXObject('Scripting.FileSystemObject');
var here = files.GetParentFolderName(WScript.ScriptFullName);
var TITLE = 'Stremio Showcase';

function helperIsUp() {
  try {
    var http = new ActiveXObject('MSXML2.ServerXMLHTTP.6.0');
    http.setTimeouts(1000, 1000, 1500, 1500);
    http.open('GET', 'http://localhost:47470/__showcase/ping', false);
    http.send();
    return http.responseText === 'showcase';
  } catch (e) { return false; }
}

function stremioWindows() {
  var found = [];
  var all = new Enumerator(GetObject('winmgmts:').ExecQuery("SELECT * FROM Win32_Process WHERE Name = 'stremio-shell-ng.exe'"));
  for (; !all.atEnd(); all.moveNext()) found.push(all.item());
  return found;
}

function main() {
  // Stremio only runs once. If it is already open with the normal look, it has to close first.
  if (!helperIsUp()) {
    var open = stremioWindows();
    if (open.length) {
      var answer = shell.Popup('Stremio is already open with its normal look (it may be hidden next to the clock).\n\nClose it and open Showcase instead?', 0, TITLE, 4 + 32 + 4096);
      if (answer !== 6) return;
      for (var i = 0; i < open.length; i++) try { open[i].Terminate(); } catch (e) { /* already closed */ }
      for (var t = 0; t < 20 && stremioWindows().length; t++) WScript.Sleep(250);
    }
  }
  var node = files.BuildPath(files.GetParentFolderName(here), 'stremio-runtime.exe'); // Comes with Stremio
  if (!files.FileExists(node)) { shell.Popup('Stremio could not be found next to the showcase folder.', 0, TITLE, 48); return; }
  shell.CurrentDirectory = here;
  shell.Run('"' + node + '" "' + files.BuildPath(here, 'helper.js') + '" --launch', 0, false);
}
main();
