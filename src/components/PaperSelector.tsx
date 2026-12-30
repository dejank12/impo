import { newId } from '@/lib/plainHttp';
import { useState, useMemo } from 'react';
import { Settings, Plus, Trash2, Pencil, Check, X, Search, AlertTriangle, ChevronDown, RotateCcw } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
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
  onResetPapers?: () => void;
}

/** A paper is compatible if it has no deviceIds (legacy / "all") or shares at least one with the active device set. */
const isCompatible = (paper: PaperType, activeDeviceIds: string[]): boolean => {
  if (!paper.deviceIds || paper.deviceIds.length === 0) return true;
  if (activeDeviceIds.length === 0) return true;
  return paper.deviceIds.some(id => activeDeviceIds.includes(id));
};

type PaperCategory = 'all' | 'offset' | 'kunmat' | 'kunsilk' | 'kunsjaj' | 'samoa' | 'gc' | 'other';

const categorize = (p: PaperType): Exclude<PaperCategory, 'all'> => {
  const n = `${p.name} ${p.manufacturer ?? ''}`.toLowerCase();
  if (/\bgc[12]\b/.test(n)) return 'gc';
  if (n.includes('kunmat')) return 'kunmat';
  if (n.includes('kunsilk')) return 'kunsilk';
  if (n.includes('kunsjaj')) return 'kunsjaj';
  if (n.includes('samoa')) return 'samoa';
  if (n.includes('offset')) return 'offset';
  return 'other';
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

const PaperSelector = ({ papers, onPapersChange, selectedPaperId, onSelectedPaperChange, devices, selectedDeviceIds, onResetPapers }: PaperSelectorProps) => {
  const { t } = useLanguage();
  const [editOpen, setEditOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerCategory, setPickerCategory] = useState<PaperCategory>('all');
  const [pickerSearch, setPickerSearch] = useState('');
  const [manageCategory, setManageCategory] = useState<PaperCategory>('all');
  const [newPaper, setNewPaper] = useState<Omit<PaperType, 'id'>>({ name: '', manufacturer: '', weight: 80, thickness: 0.1, deviceIds: [] });
  const [searchTerm, setSearchTerm] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<PaperType | null>(null);

  const deviceNameById = (id: string) => devices.find(d => d.id === id)?.name ?? id;

  const filteredPapers = papers.filter(p => {
    if (manageCategory !== 'all' && categorize(p) !== manageCategory) return false;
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

  const selectedPaper = papers.find(p => p.id === selectedPaperId);
  const selectedIsIncompatible = selectedPaper && !isCompatible(selectedPaper, selectedDeviceIds);

  // Picker list: compatible with active devices, filtered by category + search, sorted by weight
  const pickerPapers = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return papers
      .filter(p => isCompatible(p, selectedDeviceIds))
      .filter(p => pickerCategory === 'all' || categorize(p) === pickerCategory)
      .filter(p => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          (p.manufacturer ?? '').toLowerCase().includes(q) ||
          String(p.weight).includes(q)
        );
      })
      .sort((a, b) => a.weight - b.weight || a.name.localeCompare(b.name));
  }, [papers, selectedDeviceIds, pickerCategory, pickerSearch]);

  const categories: { key: PaperCategory; labelKey: 'paperCategoryAll'|'paperCategoryOffset'|'paperCategoryKunmat'|'paperCategoryKunsilk'|'paperCategoryKunsjaj'|'paperCategorySamoa'|'paperCategoryGC'|'paperCategoryOther' }[] = [
    { key: 'all', labelKey: 'paperCategoryAll' },
    { key: 'offset', labelKey: 'paperCategoryOffset' },
    { key: 'kunmat', labelKey: 'paperCategoryKunmat' },
    { key: 'kunsilk', labelKey: 'paperCategoryKunsilk' },
    { key: 'kunsjaj', labelKey: 'paperCategoryKunsjaj' },
    { key: 'samoa', labelKey: 'paperCategorySamoa' },
    { key: 'gc', labelKey: 'paperCategoryGC' },
    { key: 'other', labelKey: 'paperCategoryOther' },
  ];

  const addPaper = () => {
    if (!newPaper.name) return;
    onPapersChange([...papers, { ...newPaper, id: newId() }]);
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

  const pickPaper = (id: string) => {
    onSelectedPaperChange(id);
    setPickerOpen(false);
    setPickerSearch('');
  };

  return (
    <div className="space-y-2">
      <div className="flex items-end gap-3">
        <div className="flex-1">
          <label className="text-xs text-muted-foreground mb-1 block">{t('paperType')}</label>
          <Popover open={pickerOpen} onOpenChange={(o) => { setPickerOpen(o); if (!o) setPickerSearch(''); }}>
            <PopoverTrigger asChild>
              <Button variant="outline" className="w-full justify-between font-normal">
                <span className="truncate">
                  {selectedPaper
                    ? `${selectedPaper.name}${selectedPaper.manufacturer ? ` · ${selectedPaper.manufacturer}` : ''} — ${selectedPaper.weight}gsm (${selectedPaper.thickness}mm)`
                    : t('selectPaper')}
                </span>
                <ChevronDown className="h-4 w-4 opacity-50 shrink-0 ml-2" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
              <div className="p-2 border-b space-y-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    autoFocus
                    placeholder={t('searchByNameOrWeight')}
                    value={pickerSearch}
                    onChange={e => setPickerSearch(e.target.value)}
                    className="pl-8 h-8"
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  {categories.map(c => (
                    <Button
                      key={c.key}
                      type="button"
                      size="sm"
                      variant={pickerCategory === c.key ? 'default' : 'outline'}
                      className="h-6 px-2 text-xs"
                      onClick={() => setPickerCategory(c.key)}
                    >
                      {t(c.labelKey)}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="max-h-[320px] overflow-y-auto py-1">
                {pickerPapers.length === 0 ? (
                  <div className="px-3 py-6 text-center text-xs text-muted-foreground">{t('noPapersInCategory')}</div>
                ) : (
                  pickerPapers.map(p => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => pickPaper(p.id)}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-1.5 text-sm hover:bg-accent text-left ${p.id === selectedPaperId ? 'bg-accent/50' : ''}`}
                    >
                      <span className="truncate">
                        <span className="font-medium">{p.name}</span>
                        {p.manufacturer ? <span className="text-muted-foreground"> · {p.manufacturer}</span> : null}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground shrink-0">{p.weight}g · {p.thickness}mm</span>
                    </button>
                  ))
                )}
              </div>
            </PopoverContent>
          </Popover>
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

            <div className="flex flex-wrap gap-1">
              {categories.map(c => (
                <Button
                  key={c.key}
                  type="button"
                  size="sm"
                  variant={manageCategory === c.key ? 'default' : 'outline'}
                  className="h-7 px-2 text-xs"
                  onClick={() => setManageCategory(c.key)}
                >
                  {t(c.labelKey)}
                </Button>
              ))}
              {onResetPapers && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs ml-auto">
                      <RotateCcw className="h-3 w-3 mr-1" />
                      {t('resetToDefaults')}
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>{t('resetToDefaults')}</AlertDialogTitle>
                      <AlertDialogDescription>{t('resetPapersConfirm')}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={() => onResetPapers()}>{t('resetToDefaults')}</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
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
        <div className="flex items-center gap-1.5 text-xs text-destructive">
          <AlertTriangle className="h-3.5 w-3.5" />
          <span>{t('notCompatibleWithDevice')}</span>
        </div>
      )}
    </div>
  );
};

export default PaperSelector;
