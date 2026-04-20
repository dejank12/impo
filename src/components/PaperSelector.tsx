import { useState } from 'react';
import { Settings, Plus, Trash2, Pencil, Check, X, Search, AlertTriangle } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PaperType, PrintDevice } from '@/lib/types';
import { useLanguage } from '@/contexts/LanguageContext';

interface PaperSelectorProps {
  papers: PaperType[];
  onPapersChange: (p: PaperType[]) => void;
  selectedPaperId: string;
  onSelectedPaperChange: (id: string) => void;
  devices: PrintDevice[];
  selectedDeviceIds: string[];
}

/** A paper is compatible if it has no deviceIds (legacy / "all") or shares at least one with the active device set. */
const isCompatible = (paper: PaperType, activeDeviceIds: string[]): boolean => {
  if (!paper.deviceIds || paper.deviceIds.length === 0) return true;
  if (activeDeviceIds.length === 0) return true;
  return paper.deviceIds.some(id => activeDeviceIds.includes(id));
};

interface DeviceMultiSelectProps {
  devices: PrintDevice[];
  value: string[];
  onChange: (ids: string[]) => void;
  label: string;
}

const DeviceMultiSelect = ({ devices, value, onChange, label }: DeviceMultiSelectProps) => {
  const toggle = (id: string) => {
    onChange(value.includes(id) ? value.filter(v => v !== id) : [...value, id]);
  };
  const summary = value.length === 0
    ? label
    : value.length === devices.length
      ? `${label} (${devices.length})`
      : devices.filter(d => value.includes(d.id)).map(d => d.name).join(', ');
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 justify-start font-normal text-xs truncate max-w-[180px]">
          {summary}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-56 p-2" align="start">
        <div className="space-y-1">
          {devices.map(d => (
            <label key={d.id} className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent cursor-pointer text-sm">
              <Checkbox checked={value.includes(d.id)} onCheckedChange={() => toggle(d.id)} />
              <span>{d.name}</span>
            </label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
};

const PaperSelector = ({ papers, onPapersChange, selectedPaperId, onSelectedPaperChange, devices, selectedDeviceIds }: PaperSelectorProps) => {
  const { t } = useLanguage();
  const [editOpen, setEditOpen] = useState(false);
  const [newPaper, setNewPaper] = useState<Omit<PaperType, 'id'>>({ name: '', manufacturer: '', weight: 80, thickness: 0.1, deviceIds: [] });
  const [searchTerm, setSearchTerm] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<PaperType | null>(null);

  const deviceNameById = (id: string) => devices.find(d => d.id === id)?.name ?? id;

  const filteredPapers = papers.filter(p => {
    const q = searchTerm.toLowerCase();
    if (!q) return true;
    const deviceNames = (p.deviceIds ?? []).map(deviceNameById).join(' ').toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      (p.manufacturer ?? '').toLowerCase().includes(q) ||
      p.weight.toString().includes(searchTerm) ||
      deviceNames.includes(q)
    );
  });

  // Dropdown shows only papers compatible with the currently selected devices
  const visiblePapers = papers.filter(p => isCompatible(p, selectedDeviceIds));
  const selectedPaper = papers.find(p => p.id === selectedPaperId);
  const selectedIsIncompatible = selectedPaper && !isCompatible(selectedPaper, selectedDeviceIds);

  // If the selected paper is incompatible, still render it so the value displays
  const dropdownPapers = selectedIsIncompatible && selectedPaper
    ? [selectedPaper, ...visiblePapers.filter(p => p.id !== selectedPaper.id)]
    : visiblePapers;

  const addPaper = () => {
    if (!newPaper.name) return;
    onPapersChange([...papers, { ...newPaper, id: crypto.randomUUID() }]);
    setNewPaper({ name: '', manufacturer: '', weight: 80, thickness: 0.1, deviceIds: [] });
  };

  const removePaper = (id: string) => onPapersChange(papers.filter(p => p.id !== id));

  const startEdit = (p: PaperType) => {
    setEditingId(p.id);
    setEditDraft({ ...p, deviceIds: p.deviceIds ? [...p.deviceIds] : [] });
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
    <div className="space-y-2">
      <div className="flex items-end gap-3">
        <div className="flex-1">
          <label className="text-xs text-muted-foreground mb-1 block">{t('paperType')}</label>
          <Select value={selectedPaperId} onValueChange={onSelectedPaperChange}>
            <SelectTrigger>
              <SelectValue placeholder={t('selectPaper')} />
            </SelectTrigger>
            <SelectContent>
              {dropdownPapers.map(p => (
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
          <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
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
                  <TableHead>{t('compatibleDevices')}</TableHead>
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
                          <DeviceMultiSelect
                            devices={devices}
                            value={editDraft.deviceIds ?? []}
                            onChange={ids => setEditDraft(d => d ? { ...d, deviceIds: ids } : d)}
                            label={t('compatibleDevices')}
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
                          <div className="flex flex-wrap gap-1">
                            {(!p.deviceIds || p.deviceIds.length === 0) ? (
                              <span className="text-xs text-muted-foreground">—</span>
                            ) : (
                              p.deviceIds.map(id => (
                                <Badge key={id} variant="secondary" className="text-[10px] px-1.5 py-0">
                                  {deviceNameById(id)}
                                </Badge>
                              ))
                            )}
                          </div>
                        </TableCell>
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

            <div className="flex flex-wrap gap-2 mt-4 items-center">
              <Input
                placeholder={t('name')}
                className="flex-1 min-w-[140px]"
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
              <DeviceMultiSelect
                devices={devices}
                value={newPaper.deviceIds ?? []}
                onChange={ids => setNewPaper(p => ({ ...p, deviceIds: ids }))}
                label={t('compatibleDevices')}
              />
              <Button onClick={addPaper} size="icon"><Plus className="h-4 w-4" /></Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {selectedIsIncompatible && (
        <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
          <AlertTriangle className="h-3.5 w-3.5" />
          <span>{t('notCompatibleWithDevice')}</span>
        </div>
      )}
    </div>
  );
};

export default PaperSelector;
