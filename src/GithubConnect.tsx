import { useState, type FormEvent } from 'react';
import { connectGithub, githubRepo } from './fileStorage';

const NEW_TOKEN_URL = 'https://github.com/settings/personal-access-tokens/new';

/**
 * Shown on the hosted app while this device can only view todos.
 * Pasting a GitHub token lets it save to todos.json in the repository.
 */
export default function GithubConnect({ onConnected }: { onConnected: () => void }) {
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await connectGithub(token.trim());
      setToken('');
      onConnected();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <div className="connect">
        <p className="connect-text">
          <strong>View only.</strong> Connect GitHub on this device to add and edit todos.
        </p>
        <button className="btn small" onClick={() => setOpen(true)}>
          Connect
        </button>
      </div>
    );
  }

  return (
    <form className="connect open" onSubmit={submit}>
      <p className="connect-title">Connect this device</p>
      <ol className="connect-steps">
        <li>
          Create a token on{' '}
          <a href={NEW_TOKEN_URL} target="_blank" rel="noreferrer">
            GitHub → Fine-grained tokens
          </a>
          .
        </li>
        <li>
          Under <em>Repository access</em>, choose <em>Only select repositories</em> and pick{' '}
          <code>{githubRepo}</code>.
        </li>
        <li>
          Under <em>Permissions → Repository permissions</em>, set <em>Contents</em> to{' '}
          <em>Read and write</em>. Then generate the token.
        </li>
        <li>Paste it below. It's kept only on this device.</li>
      </ol>
      <div className="composer-row">
        <input
          className="field grow"
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder="github_pat_…"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          aria-label="GitHub token"
          autoFocus
        />
        <button className="btn" type="submit" disabled={busy || !token.trim()}>
          {busy ? 'Checking…' : 'Connect'}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      <button type="button" className="ghost small" onClick={() => setOpen(false)}>
        Cancel
      </button>
    </form>
  );
}
