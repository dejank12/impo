import { useState } from 'react';
import { Settings, Plus, Trash2, Pencil, Check, X, Search } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PaperType } from '@/lib/types';
import { useLanguage } from '@/contexts/LanguageContext';

interface PaperSelectorProps {
  papers: PaperType[];
  onPapersChange: (p: PaperType[]) => void;
  selectedPaperId: string;
  onSelectedPaperChange: (id: string) => void;
}

const PaperSelector = ({ papers, onPapersChange, selectedPaperId, onSelectedPaperChange }: PaperSelectorProps) => {
  const { t } = useLanguage();
  const [editOpen, setEditOpen] = useState(false);
  const [newPaper, setNewPaper] = useState<Omit<PaperType, 'id'>>({ name: '', manufacturer: '', weight: 80, thickness: 0.1 });
  const [searchTerm, setSearchTerm] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<PaperType | null>(null);

  const filteredPapers = papers.filter(p => {
    const q = searchTerm.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      (p.manufacturer ?? '').toLowerCase().includes(q) ||
      p.weight.toString().includes(searchTerm)
    );
  });

  const addPaper = () => {
    if (!newPaper.name) return;
    onPapersChange([...papers, { ...newPaper, id: crypto.randomUUID() }]);
    setNewPaper({ name: '', manufacturer: '', weight: 80, thickness: 0.1 });
  };

  const removePaper = (id: string) => onPapersChange(papers.filter(p => p.id !== id));

  const startEdit = (p: PaperType) => {
    setEditingId(p.id);
    setEditDraft({ ...p });
  };

  const saveEdit = () => {
    if (!editDraft || !editDraft.name) return;
    onPapersChange(papers.map(p => p.id === editDraft.id ? editDraft : p));
    setEditingId(null);
    setEditDraft(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditDraft(null);
  };

  const handleEditKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') saveEdit();
    if (e.key === 'Escape') cancelEdit();
  };

  return (
    <div className="flex items-end gap-3">
      <div className="flex-1">
        <label className="text-xs text-muted-foreground mb-1 block">{t('paperType')}</label>
        <Select value={selectedPaperId} onValueChange={onSelectedPaperChange}>
          <SelectTrigger>
            <SelectValue placeholder={t('selectPaper')} />
          </SelectTrigger>
          <SelectContent>
            {papers.map(p => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}{p.manufacturer ? ` · ${p.manufacturer}` : ''} — {p.weight}gsm ({p.thickness}mm)
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Dialog open={editOpen} onOpenChange={(open) => { setEditOpen(open); if (!open) { setSearchTerm(''); cancelEdit(); } }}>
        <DialogTrigger asChild>
          <Button variant="outline" size="icon"><Settings className="h-4 w-4" /></Button>
        </DialogTrigger>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t('managePaperTypes')}</DialogTitle>
          </DialogHeader>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t('searchByNameOrWeight')}
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="pl-9"
            />
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('name')}</TableHead>
                <TableHead>{t('manufacturer')}</TableHead>
                <TableHead>{t('weight')}</TableHead>
                <TableHead>{t('thickness')}</TableHead>
                <TableHead className="w-20"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredPapers.map(p => (
                <TableRow key={p.id}>
                  {editingId === p.id && editDraft ? (
                    <>
                      <TableCell>
                        <Input
                          value={editDraft.name}
                          onChange={e => setEditDraft(d => d ? { ...d, name: e.target.value } : d)}
                          onKeyDown={handleEditKeyDown}
                          className="h-8 text-sm"
                          autoFocus
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          value={editDraft.manufacturer ?? ''}
                          onChange={e => setEditDraft(d => d ? { ...d, manufacturer: e.target.value } : d)}
                          onKeyDown={handleEditKeyDown}
                          className="h-8 text-sm"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          value={editDraft.weight}
                          onChange={e => setEditDraft(d => d ? { ...d, weight: +e.target.value } : d)}
                          onKeyDown={handleEditKeyDown}
                          className="h-8 w-20 text-sm"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          value={editDraft.thickness}
                          step="0.01"
                          onChange={e => setEditDraft(d => d ? { ...d, thickness: +e.target.value } : d)}
                          onKeyDown={handleEditKeyDown}
                          className="h-8 w-20 text-sm"
                        />
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={saveEdit}>
                            <Check className="h-3.5 w-3.5 text-green-600" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={cancelEdit}>
                            <X className="h-3.5 w-3.5 text-muted-foreground" />
                          </Button>
                        </div>
                      </TableCell>
                    </>
                  ) : (
                    <>
                      <TableCell className="font-mono text-sm">{p.name}</TableCell>
                      <TableCell className="font-mono text-sm">{p.manufacturer ?? '—'}</TableCell>
                      <TableCell className="font-mono text-sm">{p.weight} gsm</TableCell>
                      <TableCell className="font-mono text-sm">{p.thickness} mm</TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => startEdit(p)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => removePaper(p.id)}>
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <div className="flex gap-2 mt-4">
            <Input
              placeholder={t('name')}
              value={newPaper.name}
              onChange={e => setNewPaper(p => ({ ...p, name: e.target.value }))}
            />
            <Input
              placeholder={t('manufacturer')}
              className="w-32"
              value={newPaper.manufacturer ?? ''}
              onChange={e => setNewPaper(p => ({ ...p, manufacturer: e.target.value }))}
            />
            <Input
              type="number"
              placeholder="gsm"
              className="w-20"
              value={newPaper.weight}
              onChange={e => setNewPaper(p => ({ ...p, weight: +e.target.value }))}
            />
            <Input
              type="number"
              placeholder="mm"
              className="w-20"
              step="0.01"
              value={newPaper.thickness}
              onChange={e => setNewPaper(p => ({ ...p, thickness: +e.target.value }))}
            />
            <Button onClick={addPaper} size="icon"><Plus className="h-4 w-4" /></Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PaperSelector;
