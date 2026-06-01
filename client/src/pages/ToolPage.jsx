import { useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, File, X, CheckCircle2, AlertCircle, RotateCcw, Download } from 'lucide-react';
import { toolsById, MAX_FILE_SIZE } from '../tools';
import Dropzone from '../components/Dropzone';
import Spinner from '../components/Spinner';

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${units[i]}`;
}

// Parse the accept string ("ic.pdf" / ".jpg,.png") into a matcher.
function makeValidator(accept) {
  const exts = accept.split(',').map((s) => s.trim().toLowerCase());
  return (file) => {
    const name = file.name.toLowerCase();
    return exts.some((ext) => name.endsWith(ext));
  };
}

export default function ToolPage() {
  const { id } = useParams();
  const tool = toolsById[id];

  const [files, setFiles] = useState([]);
  const [status, setStatus] = useState('idle'); // idle | working | done | error
  const [error, setError] = useState('');
  const [result, setResult] = useState(null); // { url, name }

  const isValid = useMemo(() => (tool ? makeValidator(tool.accept) : null), [tool]);

  if (!tool) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center">
        <h1 className="font-heading text-2xl font-bold">Tool not found</h1>
        <Link to="/" className="btn-primary mt-6">
          Back to all tools
        </Link>
      </div>
    );
  }

  const Icon = tool.icon;

  const addFiles = (incoming) => {
    setError('');
    const accepted = [];
    for (const f of incoming) {
      if (!isValid(f)) {
        setError(`"${f.name}" is not a supported file type. Please upload ${tool.mimeHint}.`);
        continue;
      }
      if (f.size > MAX_FILE_SIZE) {
        setError(`"${f.name}" is larger than 50MB.`);
        continue;
      }
      accepted.push(f);
    }
    if (!accepted.length) return;
    setFiles((prev) => (tool.multiple ? [...prev, ...accepted] : [accepted[0]]));
  };

  const removeFile = (idx) => setFiles((prev) => prev.filter((_, i) => i !== idx));

  const reset = () => {
    if (result?.url) URL.revokeObjectURL(result.url);
    setFiles([]);
    setStatus('idle');
    setError('');
    setResult(null);
  };

  const filenameFromHeader = (res, fallback) => {
    const cd = res.headers.get('Content-Disposition') || '';
    const match = cd.match(/filename="?([^";]+)"?/i);
    return match ? decodeURIComponent(match[1]) : fallback;
  };

  const convert = async () => {
    if (!files.length) return;
    if (tool.minFiles && files.length < tool.minFiles) {
      setError(`Please add at least ${tool.minFiles} files.`);
      return;
    }

    setStatus('working');
    setError('');

    const form = new FormData();
    if (tool.multiple) {
      files.forEach((f) => form.append('files', f));
    } else {
      form.append('file', files[0]);
    }

    try {
      const res = await fetch(tool.endpoint, { method: 'POST', body: form });

      if (!res.ok) {
        let message = 'Something went wrong. Please try again.';
        try {
          const data = await res.json();
          if (data?.error) message = data.error;
        } catch {
          /* non-JSON error */
        }
        setError(message);
        setStatus('error');
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const name = filenameFromHeader(res, tool.resultName);

      // Auto-download the result.
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();

      setResult({ url, name });
      setStatus('done');
    } catch {
      setError('Could not reach the server. Is the backend running?');
      setStatus('error');
    }
  };

  const working = status === 'working';

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 md:py-14">
      <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-brand">
        <ArrowLeft size={16} /> All tools
      </Link>

      <div className="mt-6 flex items-center gap-4">
        <span
          className="grid h-14 w-14 place-items-center rounded-2xl"
          style={{ backgroundColor: `${tool.color}15`, color: tool.color }}
        >
          <Icon size={28} />
        </span>
        <div>
          <h1 className="font-heading text-2xl font-extrabold text-ink md:text-3xl">{tool.title}</h1>
          <p className="text-sm text-gray-500">{tool.description}</p>
        </div>
      </div>

      <div className="mt-8 rounded-3xl border border-gray-100 bg-white p-5 shadow-card md:p-7">
        {/* Success state */}
        {status === 'done' ? (
          <div className="flex flex-col items-center py-10 text-center">
            <CheckCircle2 className="text-green-500" size={56} />
            <h2 className="mt-4 font-heading text-xl font-bold">Your file is ready!</h2>
            <p className="mt-1 text-sm text-gray-500">
              The download should have started automatically.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <a href={result.url} download={result.name} className="btn-primary">
                <Download size={18} /> Download again
              </a>
              <button onClick={reset} className="btn-ghost">
                <RotateCcw size={16} /> Convert another
              </button>
            </div>
          </div>
        ) : (
          <>
            {files.length === 0 ? (
              <Dropzone
                accept={tool.accept}
                multiple={tool.multiple}
                disabled={working}
                onFiles={addFiles}
              />
            ) : (
              <div>
                <ul className="space-y-2.5">
                  {files.map((f, i) => (
                    <li
                      key={`${f.name}-${i}`}
                      className="flex items-center gap-3 rounded-xl border border-gray-100 bg-mist/60 px-4 py-3"
                    >
                      <span
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-white"
                        style={{ backgroundColor: tool.color }}
                      >
                        <File size={18} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink">{f.name}</p>
                        <p className="text-xs text-gray-400">{formatBytes(f.size)}</p>
                      </div>
                      {!working && (
                        <button
                          onClick={() => removeFile(i)}
                          className="grid h-8 w-8 place-items-center rounded-lg text-gray-400 transition hover:bg-white hover:text-brand"
                          aria-label={`Remove ${f.name}`}
                        >
                          <X size={16} />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>

                {tool.multiple && !working && (
                  <Dropzone
                    accept={tool.accept}
                    multiple
                    onFiles={addFiles}
                  />
                )}
              </div>
            )}

            {error && (
              <div className="mt-4 flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-brand-dark">
                <AlertCircle size={18} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Progress bar */}
            {working && (
              <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-mist">
                <div className="h-full w-1/3 animate-[fade-up_0.3s] rounded-full bg-brand"
                     style={{ animation: 'progress 1.2s ease-in-out infinite' }} />
              </div>
            )}

            {files.length > 0 && (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                <button
                  onClick={reset}
                  disabled={working}
                  className="text-sm font-medium text-gray-500 hover:text-brand disabled:opacity-50"
                >
                  Clear
                </button>
                <button onClick={convert} disabled={working} className="btn-primary">
                  {working ? (
                    <>
                      <Spinner /> Converting…
                    </>
                  ) : (
                    <>
                      <Icon size={18} /> {tool.title}
                    </>
                  )}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <p className="mt-5 text-center text-xs text-gray-400">
        🔒 Files are processed on the server and automatically deleted after 10 minutes.
      </p>

      <style>{`
        @keyframes progress {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(400%); }
        }
      `}</style>
    </div>
  );
}
