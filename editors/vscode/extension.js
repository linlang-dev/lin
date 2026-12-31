'use strict';

const vscode = require('vscode');
const cp = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const BIN_NAME = process.platform === 'win32' ? 'lin.exe' : 'lin';
const DID_CHANGE_DEBOUNCE_MS = 200;

function resolveWorkspaceRoot(uri) {
	if (uri) {
		const folder = vscode.workspace.getWorkspaceFolder(uri);
		if (folder) {
			return folder.uri.fsPath;
		}
	}
	const folders = vscode.workspace.workspaceFolders;
	if (folders && folders.length > 0) {
		return folders[0].uri.fsPath;
	}
	return undefined;
}

// Resolve symlinks to real paths: `lin lsp` locates `std/` and `core/` relative to
// its own binary location, so launching through a symlink on PATH would otherwise miss std/core.
function canonicalize(exe) {
	try {
		return fs.realpathSync(exe);
	} catch (_) {
		return exe;
	}
}

function findOnPath(binName) {
	const pathEnv = process.env.PATH || process.env.Path || '';
	for (const dir of pathEnv.split(path.delimiter)) {
		if (!dir) continue;
		const cand = path.join(dir, binName);
		if (fs.existsSync(cand)) {
			return cand;
		}
	}
	return '';
}

function workspaceCandidateDirs(root) {
	const dirs = [];
	if (!root) {
		return dirs;
	}
	dirs.push(root);
	try {
		for (const ent of fs.readdirSync(root, { withFileTypes: true })) {
			if (ent.isDirectory() && !ent.name.startsWith('.') && ent.name !== 'node_modules') {
				dirs.push(path.join(root, ent.name));
			}
		}
	} catch (_) {
		// Ignore unreadable workspace roots.
	}
	let parent = path.dirname(root);
	for (let depth = 0; depth < 3 && parent && parent !== path.dirname(parent); depth++) {
		dirs.push(path.join(parent, 'lin'));
		parent = path.dirname(parent);
	}
	return dirs;
}

function resolveLinExecutable(uri) {
	const cfg = vscode.workspace.getConfiguration('lin', uri);
	const configured = (cfg.get('executablePath') || '').trim();
	if (configured.length > 0) {
		return canonicalize(configured);
	}
	const onPath = findOnPath(BIN_NAME);
	if (onPath) {
		return canonicalize(onPath);
	}
	const linHome = (process.env.LIN_HOME || '').trim() || path.join(os.homedir(), '.lin');
	const homeBin = path.join(linHome, 'bin', BIN_NAME);
	if (fs.existsSync(homeBin)) {
		return canonicalize(homeBin);
	}
	for (const dir of workspaceCandidateDirs(resolveWorkspaceRoot(uri))) {
		const localBin = path.join(dir, '.lin', 'bin', BIN_NAME);
		if (fs.existsSync(localBin)) {
			return canonicalize(localBin);
		}
	}
	return 'lin';
}

class LinLspClient {
	constructor(output, diagnostics) {
		this.output = output;
		this.diagnostics = diagnostics;
		this.proc = null;
		this.nextId = 1;
		this.pending = new Map();
		this.buffer = Buffer.alloc(0);
		this.ready = false;
		this.starting = null;
	}

	start(exe, cwd) {
		if (this.ready) {
			return Promise.resolve();
		}
		if (this.starting) {
			return this.starting;
		}
		this.starting = this._start(exe, cwd).finally(() => {
			this.starting = null;
		});
		return this.starting;
	}

	async _start(exe, cwd) {
		this.output.appendLine(`Starting Lin LSP: ${exe} lsp (cwd=${cwd || ''})`);
		const proc = cp.spawn(exe, ['lsp'], { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
		this.proc = proc;
		this.buffer = Buffer.alloc(0);
		proc.stdout.on('data', (chunk) => {
			if (this.proc === proc) {
				this._onData(chunk);
			}
		});
		proc.stderr.on('data', (chunk) => {
			this.output.append(chunk.toString('utf8'));
		});
		const fail = (reason) => {
			if (this.proc !== proc) {
				return;
			}
			this.output.appendLine(`Lin LSP stopped: ${reason}`);
			this.ready = false;
			this.proc = null;
			for (const [, p] of this.pending) {
				p.reject(new Error(`Lin LSP ${reason}`));
			}
			this.pending.clear();
		};
		proc.on('exit', (code) => fail(`exited with code ${code}`));
		proc.on('error', (err) => fail(`failed to start: ${err.message}`));

		await this.request('initialize', {
			processId: process.pid,
			rootUri: cwd ? vscode.Uri.file(cwd).toString() : null,
			capabilities: {}
		});
		this.notify('initialized', {});
		this.ready = true;
	}

	_sendRaw(obj) {
		if (!this.proc || !this.proc.stdin.writable) {
			return;
		}
		const payload = Buffer.from(JSON.stringify(obj), 'utf8');
		const header = Buffer.from(`Content-Length: ${payload.length}\r\n\r\n`, 'utf8');
		this.proc.stdin.write(Buffer.concat([header, payload]));
	}

	notify(method, params) {
		this._sendRaw({ jsonrpc: '2.0', method, params });
	}

	request(method, params) {
		return new Promise((resolve, reject) => {
			if (!this.proc) {
				reject(new Error('Lin LSP is not running'));
				return;
			}
			const id = this.nextId++;
			this.pending.set(id, { resolve, reject });
			this._sendRaw({ jsonrpc: '2.0', id, method, params });
		});
	}

	_onData(chunk) {
		this.buffer = Buffer.concat([this.buffer, chunk]);
		while (true) {
			const headerEnd = this.buffer.indexOf('\r\n\r\n');
			if (headerEnd < 0) {
				return;
			}
			const headerStr = this.buffer.slice(0, headerEnd).toString('ascii');
			const match = /Content-Length:\s*(\d+)/i.exec(headerStr);
			if (!match) {
				this.buffer = this.buffer.slice(headerEnd + 4);
				continue;
			}
			const len = parseInt(match[1], 10);
			const bodyStart = headerEnd + 4;
			if (this.buffer.length < bodyStart + len) {
				return;
			}
			const bodyStr = this.buffer.slice(bodyStart, bodyStart + len).toString('utf8');
			this.buffer = this.buffer.slice(bodyStart + len);
			try {
				const msg = JSON.parse(bodyStr);
				this._handleMessage(msg);
			} catch (err) {
				this.output.appendLine(`Lin LSP JSON parse error: ${err.message}`);
			}
		}
	}

	_handleMessage(msg) {
		if (msg.id !== undefined && this.pending.has(msg.id)) {
			const p = this.pending.get(msg.id);
			this.pending.delete(msg.id);
			if (msg.error) {
				p.reject(new Error(msg.error.message || 'LSP error'));
			} else {
				p.resolve(msg.result);
			}
			return;
		}
		if (msg.method === 'textDocument/publishDiagnostics' && msg.params) {
			const uri = vscode.Uri.parse(msg.params.uri);
			const list = (msg.params.diagnostics || []).map((d) => {
				const range = toRange(d.range);
				const sev = d.severity === 2
					? vscode.DiagnosticSeverity.Warning
					: d.severity === 3
						? vscode.DiagnosticSeverity.Information
						: d.severity === 4
							? vscode.DiagnosticSeverity.Hint
							: vscode.DiagnosticSeverity.Error;
				const diag = new vscode.Diagnostic(range, d.message, sev);
				diag.source = d.source || 'lin';
				if (d.code !== undefined && d.code !== '') {
					diag.code = d.code;
				}
				if (Array.isArray(d.tags) && d.tags.length > 0) {
					const tags = [];
					for (const tag of d.tags) {
						if (tag === 1) tags.push(vscode.DiagnosticTag.Unnecessary);
						else if (tag === 2) tags.push(vscode.DiagnosticTag.Deprecated);
					}
					if (tags.length > 0) diag.tags = tags;
				}
				if (Array.isArray(d.relatedInformation) && d.relatedInformation.length > 0) {
					diag.relatedInformation = d.relatedInformation.map((ri) => new vscode.DiagnosticRelatedInformation(
						new vscode.Location(vscode.Uri.parse(ri.location.uri), toRange(ri.location.range)),
						ri.message
					));
				}
				return diag;
			});
			this.diagnostics.set(uri, list);
		}
	}

	async stop() {
		if (!this.proc) {
			return;
		}
		try {
			await this.request('shutdown', null);
			this.notify('exit', null);
		} catch (_) {
			// Ignore shutdown errors.
		}
		if (this.proc) {
			this.proc.kill();
			this.proc = null;
		}
		this.ready = false;
		this.buffer = Buffer.alloc(0);
	}
}

let lspClient = null;
let lspStartFailed = false;

async function ensureLsp(uri, output, diagnostics) {
	const cfg = vscode.workspace.getConfiguration('lin', uri);
	if (!cfg.get('lsp.enable', true) || lspStartFailed) {
		return null;
	}
	if (!lspClient) {
		lspClient = new LinLspClient(output, diagnostics);
	}
	if (!lspClient.ready) {
		const exe = resolveLinExecutable(uri);
		const root = resolveWorkspaceRoot(uri);
		try {
			await lspClient.start(exe, root);
		} catch (err) {
			if (!lspStartFailed) {
				lspStartFailed = true;
				output.appendLine(`Failed to start Lin LSP: ${err.message}`);
				vscode.window.showWarningMessage(
					`Lin language server could not start (${exe} lsp). Install Lin or set "lin.executablePath".`,
					'Open Settings',
					'Show Log'
				).then((choice) => {
					if (choice === 'Open Settings') {
						vscode.commands.executeCommand('workbench.action.openSettings', 'lin.executablePath');
					} else if (choice === 'Show Log') {
						output.show(true);
					}
				});
			}
			return null;
		}
	}
	return lspClient;
}

async function restartLsp(output, diagnostics, syncOpen) {
	if (lspClient) {
		await lspClient.stop();
		lspClient = null;
	}
	lspStartFailed = false;
	diagnostics.clear();
	for (const doc of vscode.workspace.textDocuments) {
		syncOpen(doc);
	}
}

function isSupportedLspDocument(doc) {
	return !!doc && (doc.languageId === 'lin' || doc.languageId === 'lins') &&
		(doc.uri.scheme === 'file' || doc.uri.scheme === 'untitled');
}

function toPosition(position) {
	return { line: position.line, character: position.character };
}

function toRange(range) {
	return new vscode.Range(range.start.line, range.start.character, range.end.line, range.end.character);
}

function activate(context) {
	const output = vscode.window.createOutputChannel('Lin');
	const diagnostics = vscode.languages.createDiagnosticCollection('lin');
	const linSelector = [
		{ scheme: 'file', language: 'lin' },
		{ scheme: 'untitled', language: 'lin' },
		{ scheme: 'file', language: 'lins' },
		{ scheme: 'untitled', language: 'lins' }
	];
	const pendingChanges = new Map();
	const cancelPendingChange = (uriStr) => {
		const entry = pendingChanges.get(uriStr);
		if (entry) {
			clearTimeout(entry.timer);
			pendingChanges.delete(uriStr);
		}
	};
	const clearAllPendingChanges = () => {
		for (const [, entry] of pendingChanges) {
			clearTimeout(entry.timer);
		}
		pendingChanges.clear();
	};
	const flushPendingChange = async (doc) => {
		if (!doc || !isSupportedLspDocument(doc)) return;
		const uriStr = doc.uri.toString();
		const entry = pendingChanges.get(uriStr);
		if (!entry) return;
		clearTimeout(entry.timer);
		pendingChanges.delete(uriStr);
		const latestDoc = entry.doc || doc;
		const client = await ensureLsp(latestDoc.uri, output, diagnostics);
		if (!client) return;
		client.notify('textDocument/didChange', {
			textDocument: { uri: latestDoc.uri.toString(), version: latestDoc.version },
			contentChanges: [{ text: latestDoc.getText() }]
		});
	};
	const flushAllPendingChanges = async () => {
		const entries = Array.from(pendingChanges.values());
		for (const entry of entries) {
			await flushPendingChange(entry.doc);
		}
	};
	context.subscriptions.push(output, diagnostics, { dispose: clearAllPendingChanges });

	const syncOpen = async (doc) => {
		if (!isSupportedLspDocument(doc)) return;
		cancelPendingChange(doc.uri.toString());
		const client = await ensureLsp(doc.uri, output, diagnostics);
		if (!client) return;
		client.notify('textDocument/didOpen', {
			textDocument: {
				uri: doc.uri.toString(),
				languageId: doc.languageId,
				version: doc.version,
				text: doc.getText()
			}
		});
	};

	for (const doc of vscode.workspace.textDocuments) {
		syncOpen(doc);
	}

	context.subscriptions.push(
		vscode.workspace.onDidOpenTextDocument((doc) => {
			syncOpen(doc);
		}),
		vscode.workspace.onDidChangeTextDocument((ev) => {
			const doc = ev.document;
			if (!isSupportedLspDocument(doc)) return;
			if (ev.contentChanges && ev.contentChanges.length === 0) return;
			const uriStr = doc.uri.toString();
			cancelPendingChange(uriStr);
			const timer = setTimeout(() => {
				flushPendingChange(doc);
			}, DID_CHANGE_DEBOUNCE_MS);
			pendingChanges.set(uriStr, { timer, doc });
		}),
		vscode.workspace.onDidSaveTextDocument(async (doc) => {
			if (!isSupportedLspDocument(doc)) return;
			const client = await ensureLsp(doc.uri, output, diagnostics);
			if (!client) return;
			await flushPendingChange(doc);
			client.notify('textDocument/didSave', {
				textDocument: { uri: doc.uri.toString() }
			});
		}),
		vscode.workspace.onDidCloseTextDocument((doc) => {
			diagnostics.delete(doc.uri);
			if (!isSupportedLspDocument(doc)) return;
			const uriStr = doc.uri.toString();
			const pending = pendingChanges.get(uriStr);
			cancelPendingChange(uriStr);
			if (lspClient && lspClient.ready) {
				if (pending) {
					const latestDoc = pending.doc || doc;
					lspClient.notify('textDocument/didChange', {
						textDocument: { uri: uriStr, version: latestDoc.version },
						contentChanges: [{ text: latestDoc.getText() }]
					});
				}
				lspClient.notify('textDocument/didClose', {
					textDocument: { uri: uriStr }
				});
			}
		}),
		vscode.workspace.onDidChangeConfiguration(async (ev) => {
			if (!ev.affectsConfiguration('lin')) return;
			clearAllPendingChanges();
			await restartLsp(output, diagnostics, syncOpen);
		}),
		vscode.commands.registerCommand('lin.restartLanguageServer', async () => {
			clearAllPendingChanges();
			await restartLsp(output, diagnostics, syncOpen);
		})
	);

	context.subscriptions.push(
		vscode.languages.registerDocumentFormattingEditProvider(linSelector, {
			async provideDocumentFormattingEdits(document) {
				const cfg = vscode.workspace.getConfiguration('lin', document.uri);
				if (!cfg.get('format.enable', true)) {
					return [];
				}
				const client = await ensureLsp(document.uri, output, diagnostics);
				if (!client) {
					return [];
				}
				await flushPendingChange(document);
				try {
					const edits = await client.request('textDocument/formatting', {
						textDocument: { uri: document.uri.toString() },
						options: { tabSize: 4, insertSpaces: false }
					});
					if (!Array.isArray(edits)) {
						return [];
					}
					return edits.map((e) => vscode.TextEdit.replace(toRange(e.range), e.newText));
				} catch (err) {
					output.appendLine(`formatting failed: ${err.message}`);
					return [];
				}
			}
		}),
		vscode.languages.registerHoverProvider(linSelector, {
			async provideHover(document, position) {
				const client = await ensureLsp(document.uri, output, diagnostics);
				if (!client) return null;
				await flushPendingChange(document);
				try {
					const res = await client.request('textDocument/hover', {
						textDocument: { uri: document.uri.toString() },
						position: toPosition(position)
					});
					if (!res || !res.contents) return null;
					const value = typeof res.contents === 'string' ? res.contents : res.contents.value;
					return new vscode.Hover(new vscode.MarkdownString(value));
				} catch (_) {
					return null;
				}
			}
		}),
		vscode.languages.registerDefinitionProvider(linSelector, {
			async provideDefinition(document, position) {
				const client = await ensureLsp(document.uri, output, diagnostics);
				if (!client) return null;
				await flushPendingChange(document);
				try {
					const res = await client.request('textDocument/definition', {
						textDocument: { uri: document.uri.toString() },
						position: toPosition(position)
					});
					const list = Array.isArray(res) ? res : (res ? [res] : []);
					const locations = list
						.filter((r) => r && r.uri && r.range)
						.map((r) => new vscode.Location(vscode.Uri.parse(r.uri), toRange(r.range)));
					return locations.length > 0 ? locations : null;
				} catch (_) {
					return null;
				}
			}
		}),
		vscode.languages.registerReferenceProvider(linSelector, {
			async provideReferences(document, position, ctx) {
				const client = await ensureLsp(document.uri, output, diagnostics);
				if (!client) return [];
				await flushPendingChange(document);
				try {
					const res = await client.request('textDocument/references', {
						textDocument: { uri: document.uri.toString() },
						position: toPosition(position),
						context: { includeDeclaration: ctx.includeDeclaration }
					});
					if (!Array.isArray(res)) return [];
					return res
						.filter((r) => r && r.uri && r.range)
						.map((r) => new vscode.Location(vscode.Uri.parse(r.uri), toRange(r.range)));
				} catch (_) {
					return [];
				}
			}
		}),
		vscode.languages.registerRenameProvider(linSelector, {
			async provideRenameEdits(document, position, newName) {
				const client = await ensureLsp(document.uri, output, diagnostics);
				if (!client) return null;
				await flushPendingChange(document);
				const res = await client.request('textDocument/rename', {
					textDocument: { uri: document.uri.toString() },
					position: toPosition(position),
					newName
				});
				if (!res || !res.changes) return null;
				const edit = new vscode.WorkspaceEdit();
				for (const [uri, edits] of Object.entries(res.changes)) {
					for (const e of edits) {
						edit.replace(vscode.Uri.parse(uri), toRange(e.range), e.newText);
					}
				}
				return edit;
			},
			prepareRename: async (document, position) => {
				const client = await ensureLsp(document.uri, output, diagnostics);
				if (!client) return null;
				await flushPendingChange(document);
				try {
					const res = await client.request('textDocument/prepareRename', {
						textDocument: { uri: document.uri.toString() },
						position: toPosition(position)
					});
					if (!res || !res.range) return null;
					return { range: toRange(res.range), placeholder: res.placeholder };
				} catch (_) {
					return null;
				}
			}
		}),
		vscode.languages.registerDocumentSymbolProvider(linSelector, {
			async provideDocumentSymbols(document) {
				const client = await ensureLsp(document.uri, output, diagnostics);
				if (!client) return [];
				await flushPendingChange(document);
				const toSym = (s) => {
					const r = toRange(s.range);
					const sel = s.selectionRange ? toRange(s.selectionRange) : r;
					const ds = new vscode.DocumentSymbol(s.name, s.detail || '', s.kind || vscode.SymbolKind.Function, r, sel);
					if (Array.isArray(s.children)) {
						ds.children = s.children.map(toSym);
					}
					return ds;
				};
				try {
					const res = await client.request('textDocument/documentSymbol', {
						textDocument: { uri: document.uri.toString() }
					});
					return Array.isArray(res) ? res.map(toSym) : [];
				} catch (_) {
					return [];
				}
			}
		}),
		vscode.languages.registerWorkspaceSymbolProvider({
			async provideWorkspaceSymbols(query) {
				const editor = vscode.window.activeTextEditor;
				const uri = editor ? editor.document.uri : undefined;
				const client = await ensureLsp(uri, output, diagnostics);
				if (!client) return [];
				await flushAllPendingChanges();
				try {
					const res = await client.request('workspace/symbol', { query: query || '' });
					if (!Array.isArray(res)) return [];
					return res
						.filter((s) => s && s.name && s.location && s.location.uri && s.location.range)
						.map((s) => new vscode.SymbolInformation(
							s.name,
							s.kind || vscode.SymbolKind.Function,
							s.containerName || '',
							new vscode.Location(vscode.Uri.parse(s.location.uri), toRange(s.location.range))
						));
				} catch (_) {
					return [];
				}
			}
		}),
		vscode.languages.registerCodeActionsProvider(linSelector, {
			async provideCodeActions(document, range, ctx) {
				if (ctx && ctx.only && !vscode.CodeActionKind.QuickFix.intersects(ctx.only)) {
					return [];
				}
				const client = await ensureLsp(document.uri, output, diagnostics);
				if (!client) return [];
				await flushPendingChange(document);
				try {
					const params = {
						textDocument: { uri: document.uri.toString() },
						range: {
							start: toPosition(range.start),
							end: toPosition(range.end)
						},
						context: {
							diagnostics: (ctx && Array.isArray(ctx.diagnostics) ? ctx.diagnostics : []).map((d) => ({
								range: {
									start: toPosition(d.range.start),
									end: toPosition(d.range.end)
								},
								code: typeof d.code === 'object' && d.code !== null
									? String(d.code.value)
									: (d.code !== undefined ? String(d.code) : ''),
								message: d.message || ''
							}))
						}
					};
					if (ctx && ctx.only && ctx.only.value) {
						params.context.only = [ctx.only.value];
					}
					const res = await client.request('textDocument/codeAction', params);
					if (!Array.isArray(res)) return [];
					return res
						.filter((item) => item && item.title)
						.map((item) => {
							const kind = item.kind
								? new vscode.CodeActionKind(item.kind)
								: vscode.CodeActionKind.QuickFix;
							const action = new vscode.CodeAction(item.title, kind);
							if (item.isPreferred) {
								action.isPreferred = true;
							}
							if (item.edit && item.edit.changes) {
								const edit = new vscode.WorkspaceEdit();
								for (const [uri, edits] of Object.entries(item.edit.changes)) {
									if (!Array.isArray(edits)) continue;
									const targetUri = vscode.Uri.parse(uri);
									for (const e of edits) {
										if (e && e.range && e.newText !== undefined) {
											edit.replace(targetUri, toRange(e.range), e.newText);
										}
									}
								}
								action.edit = edit;
							}
							return action;
						});
				} catch (_) {
					return [];
				}
			}
		}, {
			providedCodeActionKinds: [vscode.CodeActionKind.QuickFix]
		}),
		vscode.languages.registerCompletionItemProvider(linSelector, {
			async provideCompletionItems(document, position) {
				const client = await ensureLsp(document.uri, output, diagnostics);
				if (!client) return [];
				await flushPendingChange(document);
				try {
					const res = await client.request('textDocument/completion', {
						textDocument: { uri: document.uri.toString() },
						position: toPosition(position)
					});
					if (!Array.isArray(res)) return [];
					return res.map((it) => {
						const ci = new vscode.CompletionItem(it.label, it.kind || vscode.CompletionItemKind.Text);
						if (it.detail) ci.detail = it.detail;
						return ci;
					});
				} catch (_) {
					return [];
				}
			}
		}, '.'),
		vscode.commands.registerCommand('lin.formatDocument', async () => {
			await vscode.commands.executeCommand('editor.action.formatDocument');
		}),
		vscode.commands.registerCommand('lin.runWorkspaceTests', () => {
			const editor = vscode.window.activeTextEditor;
			const uri = editor ? editor.document.uri : undefined;
			const root = resolveWorkspaceRoot(uri);
			const exe = resolveLinExecutable(uri);
			const terminal = vscode.window.createTerminal({ name: 'Lin Tests', cwd: root });
			terminal.show(true);
			const cmd = /\s/.test(exe) ? `"${exe}"` : exe;
			terminal.sendText(`${cmd} test`);
		})
	);
}

async function deactivate() {
	if (lspClient) {
		await lspClient.stop();
		lspClient = null;
	}
}

module.exports = {
	activate,
	deactivate
};
