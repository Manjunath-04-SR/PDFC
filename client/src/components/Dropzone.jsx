import { useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';

export default function Dropzone({ accept, multiple, disabled, onFiles }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const emit = (fileList) => {
    const arr = Array.from(fileList || []);
    if (arr.length) onFiles(arr);
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    emit(e.dataTransfer.files);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => !disabled && inputRef.current?.click()}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && inputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-14 text-center transition
        ${disabled ? 'cursor-not-allowed opacity-60' : ''}
        ${dragging ? 'border-brand bg-brand/5' : 'border-gray-300 bg-mist hover:border-brand hover:bg-brand/5'}`}
    >
      <span
        className={`grid h-16 w-16 place-items-center rounded-full transition ${
          dragging ? 'bg-brand text-white' : 'bg-white text-brand shadow-card'
        }`}
      >
        <UploadCloud size={30} />
      </span>
      <p className="mt-4 font-heading text-lg font-bold text-ink">
        {dragging ? 'Drop your file here' : 'Drag & drop your file here'}
      </p>
      <p className="mt-1 text-sm text-gray-500">
        or <span className="font-semibold text-brand">browse</span> from your computer
      </p>
      <p className="mt-3 text-xs text-gray-400">
        Accepted: {accept} · up to 50MB{multiple ? ' · multiple files' : ''}
      </p>

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        disabled={disabled}
        onChange={(e) => {
          emit(e.target.files);
          e.target.value = ''; // allow re-selecting the same file
        }}
      />
    </div>
  );
}
