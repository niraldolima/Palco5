import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { BLOCK_CATEGORIES, type Block } from '../types/repertoire';

interface BlockModalProps {
  initialBlock: Block | null;
  suggestedNumber: number;
  onSave: (data: { name: string; category: string; notes: string }) => void;
  onClose: () => void;
}

export function BlockModal({
  initialBlock,
  suggestedNumber,
  onSave,
  onClose,
}: BlockModalProps) {
  const [name, setName] = useState(
    initialBlock?.name ?? `Bloco ${suggestedNumber} — Repertório`,
  );
  const [category, setCategory] = useState(initialBlock?.category ?? 'Eclético');
  const [notes, setNotes] = useState(initialBlock?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Digite um nome para o bloco.');
      return;
    }
    onSave({ name: trimmed, category, notes: notes.trim() });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-sheet"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="block-modal-title"
      >
        <div className="modal-header">
          <h2 className="modal-title" id="block-modal-title">
            {initialBlock ? 'Editar bloco' : 'Novo bloco (5 músicas)'}
          </h2>
          <button type="button" className="btn-icon-sm" onClick={onClose} aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-group">
            <label className="form-label" htmlFor="block-name-input">
              Nome do bloco
            </label>
            <input
              id="block-name-input"
              className="form-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Abertura Acústica"
              autoFocus
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="block-category-select">
              Estilo principal
            </label>
            <select
              id="block-category-select"
              className="form-select"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {BLOCK_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="block-notes-input">
              Notas de palco (opcional)
            </label>
            <textarea
              id="block-notes-input"
              className="form-textarea"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: Começar mais calmo e subir a energia na música 4"
            />
          </div>

          {error && <div className="error-box">{error}</div>}

          <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
            <button type="button" className="btn-secondary" style={{ flex: 1, height: 46 }} onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary" style={{ flex: 2, height: 46 }}>
              {initialBlock ? 'Salvar bloco' : 'Criar bloco'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
