'use strict';

const vscode = require('vscode');
const cp = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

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

function resolveLinExecutable(uri) {
	const cfg = vscode.workspace.getConfiguration('lin', uri);
	const configured = (cfg.get('executablePath') || '').trim();
	if (configured.length > 0) {
		return configured;
	}
	const binName = process.platform === 'win32' ? 'lin.exe' : 'lin';
	if (findOnPath(binName)) {
		return 'lin';
	}
	const linHome = (process.env.LIN_HOME || '').trim() || path.join(os.homedir(), '.lin');
	const homeBin = path.join(linHome, 'bin', binName);
	if (fs.existsSync(homeBin)) {
		return homeBin;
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
	}

	async start(exe, cwd) {
		if (this.proc) {
			return;
		}
		this.output.appendLine(`Starting Lin LSP: ${exe} lsp (cwd=${cwd || ''})`);
		this.proc = cp.spawn(exe, ['lsp'], { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
		this.proc.stdout.on('data', (chunk) => this._onData(chunk));
		this.proc.stderr.on('data', (chunk) => {
			this.output.append(chunk.toString('utf8'));
		});
		this.proc.on('exit', (code) => {
			this.output.appendLine(`Lin LSP exited with code ${code}`);
			this.ready = false;
			this.proc = null;
			for (const [, p] of this.pending) {
				p.reject(new Error('Lin LSP exited'));
			}
			this.pending.clear();
		});
		this.proc.on('error', (err) => {
			this.output.appendLine(`Lin LSP error: ${err.message}`);
		});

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
				const range = new vscode.Range(
					d.range.start.line,
					d.range.start.character,
					d.range.end.line,
					d.range.end.character
				);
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
					diag.relatedInformation = d.relatedInformation.map((ri) => {
						const r = ri.location.range;
						return new vscode.DiagnosticRelatedInformation(
							new vscode.Location(
								vscode.Uri.parse(ri.location.uri),
								new vscode.Range(r.start.line, r.start.character, r.end.line, r.end.character)
							),
							ri.message
						);
					});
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
	}
}

let lspClient = null;

async function ensureLsp(uri, output, diagnostics) {
	const cfg = vscode.workspace.getConfiguration('lin', uri);
	if (!cfg.get('lsp.enable', true)) {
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
			output.appendLine(`Failed to start Lin LSP: ${err.message}`);
			return null;
		}
	}
	return lspClient;
}

function isSupportedLspDocument(doc) {
	return !!doc && doc.languageId === 'lin' && (doc.uri.scheme === 'file' || doc.uri.scheme === 'untitled');
}

function activate(context) {
	const output = vscode.window.createOutputChannel('Lin');
	const diagnostics = vscode.languages.createDiagnosticCollection('lin');
	const linSelector = [
		{ scheme: 'file', language: 'lin' },
		{ scheme: 'untitled', language: 'lin' }
	];
	context.subscriptions.push(output, diagnostics);

	const syncOpen = async (doc) => {
		if (!isSupportedLspDocument(doc)) return;
		const client = await ensureLsp(doc.uri, output, diagnostics);
		if (!client) return;
		client.notify('textDocument/didOpen', {
			textDocument: {
				uri: doc.uri.toString(),
				languageId: 'lin',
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
		vscode.workspace.onDidChangeTextDocument(async (ev) => {
			const doc = ev.document;
			if (!isSupportedLspDocument(doc)) return;
			const client = await ensureLsp(doc.uri, output, diagnostics);
			if (!client) return;
			client.notify('textDocument/didChange', {
				textDocument: { uri: doc.uri.toString(), version: doc.version },
				contentChanges: [{ text: doc.getText() }]
			});
		}),
		vscode.workspace.onDidSaveTextDocument(async (doc) => {
			if (!isSupportedLspDocument(doc)) return;
			const client = await ensureLsp(doc.uri, output, diagnostics);
			if (!client) return;
			client.notify('textDocument/didSave', {
				textDocument: { uri: doc.uri.toString() }
			});
		}),
		vscode.workspace.onDidCloseTextDocument((doc) => {
			diagnostics.delete(doc.uri);
			if (!isSupportedLspDocument(doc)) return;
			if (lspClient && lspClient.ready) {
				lspClient.notify('textDocument/didClose', {
					textDocument: { uri: doc.uri.toString() }
				});
			}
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
				try {
					const edits = await client.request('textDocument/formatting', {
						textDocument: { uri: document.uri.toString() },
						options: { tabSize: 4, insertSpaces: false }
					});
					if (!Array.isArray(edits)) {
						return [];
					}
					return edits.map((e) => {
						const range = new vscode.Range(
							e.range.start.line,
							e.range.start.character,
							e.range.end.line,
							e.range.end.character
						);
						return vscode.TextEdit.replace(range, e.newText);
					});
				} catch (err) {
					output.appendLine(`formatting failed: ${err.message}`);
					return [];
				}
			}
		})
	);

	context.subscriptions.push(
		vscode.languages.registerHoverProvider(linSelector, {
			async provideHover(document, position) {
				const client = await ensureLsp(document.uri, output, diagnostics);
				if (!client) return null;
				try {
					const res = await client.request('textDocument/hover', {
						textDocument: { uri: document.uri.toString() },
						position: { line: position.line, character: position.character }
					});
					if (!res || !res.contents) return null;
					const value = typeof res.contents === 'string' ? res.contents : res.contents.value;
					return new vscode.Hover(new vscode.MarkdownString(value));
				} catch (_) {
					return null;
				}
			}
		})
	);

	context.subscriptions.push(
		vscode.languages.registerDefinitionProvider(linSelector, {
			async provideDefinition(document, position) {
				const client = await ensureLsp(document.uri, output, diagnostics);
				if (!client) return null;
				try {
					const res = await client.request('textDocument/definition', {
						textDocument: { uri: document.uri.toString() },
						position: { line: position.line, character: position.character }
					});
					if (!res || !res.uri || !res.range) return null;
					const range = new vscode.Range(
						res.range.start.line,
						res.range.start.character,
						res.range.end.line,
						res.range.end.character
					);
					return new vscode.Location(vscode.Uri.parse(res.uri), range);
				} catch (_) {
					return null;
				}
			}
		})
	);

	context.subscriptions.push(
		vscode.languages.registerDocumentSymbolProvider(linSelector, {
			async provideDocumentSymbols(document) {
				const client = await ensureLsp(document.uri, output, diagnostics);
				if (!client) return [];
				const toSym = (s) => {
					const r = new vscode.Range(s.range.start.line, s.range.start.character, s.range.end.line, s.range.end.character);
					const ds = new vscode.DocumentSymbol(s.name, s.detail || '', s.kind || vscode.SymbolKind.Function, r, r);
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
		vscode.languages.registerCompletionItemProvider(linSelector, {
			async provideCompletionItems(document, position) {
				const client = await ensureLsp(document.uri, output, diagnostics);
				if (!client) return [];
				try {
					const res = await client.request('textDocument/completion', {
						textDocument: { uri: document.uri.toString() },
						position: { line: position.line, character: position.character }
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
