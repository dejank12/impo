import { useState } from 'react';
import { Settings, Plus, Trash2, CheckSquare, Pencil, Check, X, Search, Sliders } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { PrintDevice, PaperSize, DeviceMode } from '@/lib/types';
import { newId } from '@/lib/plainHttp';
import { useLanguage } from '@/contexts/LanguageContext';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { resolveDeviceMode } from '@/lib/calculations';

interface DeviceSelectorProps {
  devices: PrintDevice[];
  onDevicesChange: (d: PrintDevice[]) => void;
  selectedIds: string[];
  onSelectedChange: (ids: string[]) => void;
  paperSizes: PaperSize[];
  onPaperSizesChange: (ps: PaperSize[]) => void;
  deviceMode?: DeviceMode;
  onDeviceModeChange?: (m: DeviceMode) => void;
  /** 'list' = the per-job checklist (sidebar); 'manage' = header button that edits machines and their papers. */
  part?: 'list' | 'manage';
}

const DeviceSelector = ({
  devices, onDevicesChange, selectedIds, onSelectedChange,
  paperSizes, onPaperSizesChange,
  deviceMode = 'duplex', onDeviceModeChange, part = 'list',
}: DeviceSelectorProps) => {
  const { t } = useLanguage();
  const [editOpen, setEditOpen] = useState(false);
  const [paperOpen, setPaperOpen] = useState(false);
  const [paperDeviceId, setPaperDeviceId] = useState<string | null>(null);
  const [newDigital, setNewDigital] = useState({ name: '', shortSideMargin: 4, longSideMargin: 4 });
  const [newOffset, setNewOffset] = useState({
    name: '', gripperMargin: 10, colorBarMargin: 8, productionGutter: 5,
    maxSheetWidth: 720, maxSheetHeight: 1020,
  });
  const [editingDeviceId, setEditingDeviceId] = useState<string | null>(null);
  const [editDeviceDraft, setEditDeviceDraft] = useState<PrintDevice | null>(null);
  const [newPaper, setNewPaper] = useState({ name: '', width: 320, height: 450 });
  const [paperSearch, setPaperSearch] = useState('');
  const [editingPaperId, setEditingPaperId] = useState<string | null>(null);
  const [editPaperDraft, setEditPaperDraft] = useState<PaperSize | null>(null);

  const toggleDevice = (id: string) => {
    onSelectedChange(
      selectedIds.includes(id)
        ? selectedIds.filter(x => x !== id)
        : [...selectedIds, id]
    );
  };

  const selectAll = () => onSelectedChange(devices.map(d => d.id));

  const addDigitalDevice = () => {
    if (!newDigital.name) return;
    const d: PrintDevice = { ...newDigital, id: newId(), kind: 'digital' };
    onDevicesChange([...devices, d]);
    setNewDigital({ name: '', shortSideMargin: 4, longSideMargin: 4 });
  };

  const addOffsetDevice = () => {
    if (!newOffset.name) return;
    const d: PrintDevice = {
      id: newId(),
      kind: 'offset',
      name: newOffset.name,
      shortSideMargin: 0,
      longSideMargin: 0,
      gripperMargin: newOffset.gripperMargin,
      colorBarMargin: newOffset.colorBarMargin,
      productionGutter: newOffset.productionGutter,
      maxSheetWidth: newOffset.maxSheetWidth,
      maxSheetHeight: newOffset.maxSheetHeight,
    };
    onDevicesChange([...devices, d]);
    setNewOffset({
      name: '', gripperMargin: 10, colorBarMargin: 8, productionGutter: 5,
      maxSheetWidth: 720, maxSheetHeight: 1020,
    });
  };

  const startDeviceEdit = (d: PrintDevice) => {
    setEditingDeviceId(d.id);
    setEditDeviceDraft({ ...d });
  };
  const cancelDeviceEdit = () => {
    setEditingDeviceId(null);
    setEditDeviceDraft(null);
  };
  const saveDeviceEdit = () => {
    if (!editDeviceDraft || !editDeviceDraft.name) return;
    onDevicesChange(devices.map(d => d.id === editDeviceDraft.id ? editDeviceDraft : d));
    cancelDeviceEdit();
  };
  const patchDraft = (patch: Partial<PrintDevice>) => {
    setEditDeviceDraft(d => d ? { ...d, ...patch } : d);
  };
  const updateDeviceField = (id: string, patch: Partial<PrintDevice>) => {
    onDevicesChange(devices.map(d => d.id === id ? { ...d, ...patch } : d));
  };

  const removeDevice = (id: string) => {
    onDevicesChange(devices.filter(d => d.id !== id));
    onSelectedChange(selectedIds.filter(x => x !== id));
    onPaperSizesChange(paperSizes.filter(p => p.deviceId !== id));
  };

  const openPaperSizes = (deviceId: string) => {
    setPaperDeviceId(deviceId);
    setPaperOpen(true);
    setPaperSearch('');
    cancelPaperEdit();
  };

  const addPaperSize = () => {
    if (!paperDeviceId || !(newPaper.width > 0 && newPaper.height > 0)) return;
    onPaperSizesChange([...paperSizes, {
      ...newPaper,
      name: newPaper.name.trim() || `${newPaper.width} x ${newPaper.height}`,
      id: newId(),
      deviceId: paperDeviceId,
    }]);
    setNewPaper({ name: '', width: 320, height: 450 });
  };

  const removePaperSize = (id: string) => onPaperSizesChange(paperSizes.filter(p => p.id !== id));

  const startPaperEdit = (p: PaperSize) => {
    setEditingPaperId(p.id);
    setEditPaperDraft({ ...p });
  };

  const savePaperEdit = () => {
    if (!editPaperDraft || !editPaperDraft.name) return;
    onPaperSizesChange(paperSizes.map(p => p.id === editPaperDraft.id ? editPaperDraft : p));
    cancelPaperEdit();
  };

  const cancelPaperEdit = () => {
    setEditingPaperId(null);
    setEditPaperDraft(null);
  };

  const handlePaperEditKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') savePaperEdit();
    if (e.key === 'Escape') cancelPaperEdit();
  };

  const devicePapers = paperDeviceId ? paperSizes.filter(p => p.deviceId === paperDeviceId) : [];
  const filteredDevicePapers = devicePapers.filter(p =>
    p.name.toLowerCase().includes(paperSearch.toLowerCase()) ||
    p.width.toString().includes(paperSearch) ||
    p.height.toString().includes(paperSearch)
  );
  const paperDeviceName = paperDeviceId ? devices.find(d => d.id === paperDeviceId)?.name : '';

  const digitalDevices = devices.filter(d => d.kind !== 'offset');
  const offsetDevices = devices.filter(d => d.kind === 'offset');

  const anySelectedHasModes = devices.some(d => selectedIds.includes(d.id) && d.modes);

  // ---- mode-margin helpers ----
  const setDeviceModeMargins = (id: string, mode: DeviceMode, patch: Partial<{ shortSideMargin: number; longSideMargin: number }>) => {
    onDevicesChange(devices.map(d => {
      if (d.id !== id) return d;
      const cur = d.modes?.[mode] ?? { shortSideMargin: d.shortSideMargin, longSideMargin: d.longSideMargin };
      return { ...d, modes: { ...d.modes, [mode]: { ...cur, ...patch } } };
    }));
  };
  const addModeToDevice = (id: string, mode: DeviceMode) => {
    onDevicesChange(devices.map(d => {
      if (d.id !== id) return d;
      if (d.modes?.[mode]) return d;
      return { ...d, modes: { ...d.modes, [mode]: { shortSideMargin: d.shortSideMargin, longSideMargin: d.longSideMargin } } };
    }));
  };
  const removeModeFromDevice = (id: string, mode: DeviceMode) => {
    onDevicesChange(devices.map(d => {
      if (d.id !== id || !d.modes) return d;
      const next = { ...d.modes };
      delete next[mode];
      const hasAny = next.simplex || next.duplex;
      return { ...d, modes: hasAny ? next : undefined };
    }));
  };

  // Machines and their papers are edited from the header (dk, 2026-12-13): the sidebar
  // only says which machines this job may use.
  if (part === 'manage') {
    return (
      <>
        <Button variant="outline" size="sm" className="gap-1.5 h-9" onClick={() => setEditOpen(true)} data-testid="manage-machines">
          <Settings className="h-4 w-4" />
          {t('machinesAndPapers')}
        </Button>
        <Dialog open={editOpen} onOpenChange={setEditOpen}>
          <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
            <DialogHeader><DialogTitle>{t('machinesAndPapers')}</DialogTitle></DialogHeader>
            <Tabs defaultValue="digital" className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="digital">{t('digital')} ({digitalDevices.length})</TabsTrigger>
                <TabsTrigger value="offset">{t('offset')} ({offsetDevices.length})</TabsTrigger>
              </TabsList>

              {/* ===== Digital tab ===== */}
              <TabsContent value="digital" className="space-y-3">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('name')}</TableHead>
                      <TableHead>{t('shortMargin')}</TableHead>
                      <TableHead>{t('longMargin')}</TableHead>
                      <TableHead>{t('papers')}</TableHead>
                      <TableHead className="w-28"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {digitalDevices.map(d => {
                      const isEditing = editingDeviceId === d.id && editDeviceDraft;
                      return (
                        <TableRow key={d.id}>
                          {isEditing ? (
                            <>
                              <TableCell>
                                <Input value={editDeviceDraft!.name} onChange={e => patchDraft({ name: e.target.value })} className="h-8 text-sm" autoFocus />
                              </TableCell>
                              <TableCell>
                                <Input type="number" value={editDeviceDraft!.shortSideMargin} onChange={e => patchDraft({ shortSideMargin: +e.target.value })} className="h-8 w-20 text-sm" />
                              </TableCell>
                              <TableCell>
                                <Input type="number" value={editDeviceDraft!.longSideMargin} onChange={e => patchDraft({ longSideMargin: +e.target.value })} className="h-8 w-20 text-sm" />
                              </TableCell>
                              <TableCell />
                              <TableCell>
                                <div className="flex gap-1">
                                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={saveDeviceEdit}><Check className="h-3.5 w-3.5 text-green-600" /></Button>
                                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={cancelDeviceEdit}><X className="h-3.5 w-3.5 text-muted-foreground" /></Button>
                                </div>
                              </TableCell>
                            </>
                          ) : (
                            <>
                              <TableCell className="font-mono text-sm">{d.name}</TableCell>
                              <TableCell className="font-mono text-sm">{d.shortSideMargin} mm</TableCell>
                              <TableCell className="font-mono text-sm">{d.longSideMargin} mm</TableCell>
                              <TableCell>
                                <Button variant="link" size="sm" onClick={() => { setEditOpen(false); openPaperSizes(d.id); }}>
                                  {paperSizes.filter(p => p.deviceId === d.id).length} {t('sizes')}
                                </Button>
                              </TableCell>
                              <TableCell>
                                <div className="flex gap-1">
                                  <Popover>
                                    <PopoverTrigger asChild>
                                      <Button variant="ghost" size="icon" className={`h-8 w-8 ${d.modes ? 'text-primary' : ''}`} title={t('modes')}>
                                        <Sliders className="h-3.5 w-3.5" />
                                      </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-72 space-y-3">
                                      <div className="text-xs font-medium text-muted-foreground">{t('printMode')}</div>
                                      {(['simplex', 'duplex'] as const).map(mode => {
                                        const m = d.modes?.[mode];
                                        return (
                                          <div key={mode} className="space-y-1">
                                            <div className="flex items-center justify-between">
                                              <span className="text-xs font-medium">{t(mode)}</span>
                                              {m ? (
                                                <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => removeModeFromDevice(d.id, mode)}>
                                                  <X className="h-3 w-3" />
                                                </Button>
                                              ) : (
                                                <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => addModeToDevice(d.id, mode)}>
                                                  <Plus className="h-3 w-3" />
                                                </Button>
                                              )}
                                            </div>
                                            {m && (
                                              <div className="flex gap-2 items-center">
                                                <label className="text-xs text-muted-foreground w-12">{t('short')}</label>
                                                <Input type="number" value={m.shortSideMargin} onChange={e => setDeviceModeMargins(d.id, mode, { shortSideMargin: +e.target.value })} className="h-7 w-16 text-xs" />
                                                <label className="text-xs text-muted-foreground w-10">{t('long')}</label>
                                                <Input type="number" value={m.longSideMargin} onChange={e => setDeviceModeMargins(d.id, mode, { longSideMargin: +e.target.value })} className="h-7 w-16 text-xs" />
                                              </div>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </PopoverContent>
                                  </Popover>
                                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => startDeviceEdit(d)}><Pencil className="h-3.5 w-3.5" /></Button>
                                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => removeDevice(d.id)}><Trash2 className="h-3.5 w-3.5 text-destructive" /></Button>
                                </div>
                              </TableCell>
                            </>
                          )}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                <div className="flex gap-2">
                  <Input placeholder={t('deviceName')} className="flex-1" value={newDigital.name} onChange={e => setNewDigital(p => ({ ...p, name: e.target.value }))} />
                  <Input type="number" placeholder={t('short')} className="w-20" value={newDigital.shortSideMargin} onChange={e => setNewDigital(p => ({ ...p, shortSideMargin: +e.target.value }))} />
                  <Input type="number" placeholder={t('long')} className="w-20" value={newDigital.longSideMargin} onChange={e => setNewDigital(p => ({ ...p, longSideMargin: +e.target.value }))} />
                  <Button onClick={addDigitalDevice} size="icon"><Plus className="h-4 w-4" /></Button>
                </div>
              </TabsContent>

              {/* ===== Offset tab ===== */}
              <TabsContent value="offset" className="space-y-3">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('name')}</TableHead>
                      <TableHead>{t('gripper')}</TableHead>
                      <TableHead>{t('colorBar')}</TableHead>
                      <TableHead>{t('gutter')}</TableHead>
                      <TableHead>{t('maxSheet')} (W×H)</TableHead>
                      <TableHead>{t('papers')}</TableHead>
                      <TableHead className="w-28"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {offsetDevices.map(d => {
                      const isEditing = editingDeviceId === d.id && editDeviceDraft;
                      return (
                        <TableRow key={d.id}>
                          {isEditing ? (
                            <>
                              <TableCell><Input value={editDeviceDraft!.name} onChange={e => patchDraft({ name: e.target.value })} className="h-8 text-sm" autoFocus /></TableCell>
                              <TableCell><Input type="number" value={editDeviceDraft!.gripperMargin ?? 0} onChange={e => patchDraft({ gripperMargin: +e.target.value })} className="h-8 w-16 text-sm" /></TableCell>
                              <TableCell><Input type="number" value={editDeviceDraft!.colorBarMargin ?? 0} onChange={e => patchDraft({ colorBarMargin: +e.target.value })} className="h-8 w-16 text-sm" /></TableCell>
                              <TableCell><Input type="number" value={editDeviceDraft!.productionGutter ?? 0} onChange={e => patchDraft({ productionGutter: +e.target.value })} className="h-8 w-16 text-sm" /></TableCell>
                              <TableCell>
                                <div className="flex gap-1 items-center">
                                  <Input type="number" value={editDeviceDraft!.maxSheetWidth ?? 0} onChange={e => patchDraft({ maxSheetWidth: +e.target.value })} className="h-8 w-16 text-sm" />
                                  <span className="text-muted-foreground">×</span>
                                  <Input type="number" value={editDeviceDraft!.maxSheetHeight ?? 0} onChange={e => patchDraft({ maxSheetHeight: +e.target.value })} className="h-8 w-16 text-sm" />
                                </div>
                              </TableCell>
                              <TableCell />
                              <TableCell>
                                <div className="flex gap-1">
                                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={saveDeviceEdit}><Check className="h-3.5 w-3.5 text-green-600" /></Button>
                                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={cancelDeviceEdit}><X className="h-3.5 w-3.5 text-muted-foreground" /></Button>
                                </div>
                              </TableCell>
                            </>
                          ) : (
                            <>
                              <TableCell className="font-mono text-sm">{d.name}</TableCell>
                              <TableCell className="font-mono text-sm">{d.gripperMargin ?? '—'} mm</TableCell>
                              <TableCell className="font-mono text-sm">{d.colorBarMargin ?? '—'} mm</TableCell>
                              <TableCell className="font-mono text-sm">{d.productionGutter ?? 0} mm</TableCell>
                              <TableCell className="font-mono text-sm">{d.maxSheetWidth ?? '—'}×{d.maxSheetHeight ?? '—'}</TableCell>
                              <TableCell>
                                <Button variant="link" size="sm" onClick={() => { setEditOpen(false); openPaperSizes(d.id); }}>
                                  {paperSizes.filter(p => p.deviceId === d.id).length} {t('sizes')}
                                </Button>
                              </TableCell>
                              <TableCell>
                                <div className="flex gap-1">
                                  <Popover>
                                    <PopoverTrigger asChild>
                                      <Button variant="ghost" size="icon" className="h-8 w-8" title={t('advanced')}><Sliders className="h-3.5 w-3.5" /></Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-72 space-y-2">
                                      <div className="text-xs font-medium text-muted-foreground">{t('advanced')}</div>
                                      {([
                                        ['minSheetWidth', t('minSheet') + ' W'],
                                        ['minSheetHeight', t('minSheet') + ' H'],
                                        ['maxPaperThickness', t('maxPaperThickness')],
                                        ['maxSignatureThickness', t('maxSignatureThickness')],
                                        ['makeReadyWaste', t('makeReadyWaste')],
                                        ['minEconomicalRun', t('minEconomicalRun')],
                                      ] as const).map(([key, label]) => (
                                        <div key={key} className="flex items-center gap-2">
                                          <label className="text-xs flex-1">{label}</label>
                                          <Input
                                            type="number"
                                            value={(d as any)[key] ?? ''}
                                            onChange={e => updateDeviceField(d.id, { [key]: e.target.value === '' ? undefined : +e.target.value } as Partial<PrintDevice>)}
                                            className="h-8 w-24 text-sm"
                                          />
                                        </div>
                                      ))}
                                    </PopoverContent>
                                  </Popover>
                                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => startDeviceEdit(d)}><Pencil className="h-3.5 w-3.5" /></Button>
                                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => removeDevice(d.id)}><Trash2 className="h-3.5 w-3.5 text-destructive" /></Button>
                                </div>
                              </TableCell>
                            </>
                          )}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                <div className="grid grid-cols-[1fr_auto_auto_auto_auto_auto_auto] gap-2 items-center">
                  <Input placeholder={t('deviceName')} value={newOffset.name} onChange={e => setNewOffset(p => ({ ...p, name: e.target.value }))} />
                  <Input type="number" placeholder={t('gripper')} className="w-20" value={newOffset.gripperMargin} onChange={e => setNewOffset(p => ({ ...p, gripperMargin: +e.target.value }))} />
                  <Input type="number" placeholder={t('colorBar')} className="w-20" value={newOffset.colorBarMargin} onChange={e => setNewOffset(p => ({ ...p, colorBarMargin: +e.target.value }))} />
                  <Input type="number" placeholder={t('gutter')} className="w-20" value={newOffset.productionGutter} onChange={e => setNewOffset(p => ({ ...p, productionGutter: +e.target.value }))} />
                  <Input type="number" placeholder="W" className="w-20" value={newOffset.maxSheetWidth} onChange={e => setNewOffset(p => ({ ...p, maxSheetWidth: +e.target.value }))} />
                  <Input type="number" placeholder="H" className="w-20" value={newOffset.maxSheetHeight} onChange={e => setNewOffset(p => ({ ...p, maxSheetHeight: +e.target.value }))} />
                  <Button onClick={addOffsetDevice} size="icon"><Plus className="h-4 w-4" /></Button>
                </div>
              </TabsContent>
            </Tabs>
          </DialogContent>
        </Dialog>

      {/* Device paper sizes dialog */}
      <Dialog open={paperOpen} onOpenChange={(open) => { setPaperOpen(open); if (!open) { setPaperSearch(''); cancelPaperEdit(); } }}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{t('paperSizesFor')} {paperDeviceName}</DialogTitle></DialogHeader>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t('searchByNameOrDimensions')}
              value={paperSearch}
              onChange={e => setPaperSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('name')}</TableHead>
                <TableHead>{t('width')}</TableHead>
                <TableHead>{t('height')}</TableHead>
                <TableHead className="w-20"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredDevicePapers.map(p => (
                <TableRow key={p.id}>
                  {editingPaperId === p.id && editPaperDraft ? (
                    <>
                      <TableCell>
                        <Input
                          value={editPaperDraft.name}
                          onChange={e => setEditPaperDraft(d => d ? { ...d, name: e.target.value } : d)}
                          onKeyDown={handlePaperEditKeyDown}
                          className="h-8 text-sm"
                          autoFocus
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          value={editPaperDraft.width}
                          onChange={e => setEditPaperDraft(d => d ? { ...d, width: +e.target.value } : d)}
                          onKeyDown={handlePaperEditKeyDown}
                          className="h-8 w-20 text-sm"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          value={editPaperDraft.height}
                          onChange={e => setEditPaperDraft(d => d ? { ...d, height: +e.target.value } : d)}
                          onKeyDown={handlePaperEditKeyDown}
                          className="h-8 w-20 text-sm"
                        />
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={savePaperEdit}>
                            <Check className="h-3.5 w-3.5 text-green-600" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={cancelPaperEdit}>
                            <X className="h-3.5 w-3.5 text-muted-foreground" />
                          </Button>
                        </div>
                      </TableCell>
                    </>
                  ) : (
                    <>
                      <TableCell className="font-mono text-sm">{p.name}</TableCell>
                      <TableCell className="font-mono text-sm">{p.width} mm</TableCell>
                      <TableCell className="font-mono text-sm">{p.height} mm</TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => startPaperEdit(p)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => removePaperSize(p.id)}>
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
            <Input placeholder={`${newPaper.width} x ${newPaper.height}`} aria-label={t('name')} className="flex-1" value={newPaper.name} onChange={e => setNewPaper(p => ({ ...p, name: e.target.value }))} />
            <Input type="number" placeholder={t('width')} className="w-20" value={newPaper.width} onChange={e => setNewPaper(p => ({ ...p, width: +e.target.value }))} />
            <Input type="number" placeholder={t('height')} className="w-20" value={newPaper.height} onChange={e => setNewPaper(p => ({ ...p, height: +e.target.value }))} />
            <Button onClick={addPaperSize} size="icon" aria-label={t('addPaperSize')} data-testid="add-paper-size"><Plus className="h-4 w-4" /></Button>
          </div>
        </DialogContent>
      </Dialog>
      </>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={selectAll} className="gap-1.5">
          <CheckSquare className="h-3.5 w-3.5" />
          {t('selectAll')}
        </Button>
        {anySelectedHasModes && onDeviceModeChange && (
          <div className="flex basis-full items-center gap-2" data-testid="print-mode">
            <span className="text-xs text-muted-foreground">{t('printMode')}</span>
            <ToggleGroup
              type="single"
              value={deviceMode}
              onValueChange={(v) => v && onDeviceModeChange(v as DeviceMode)}
              size="sm"
              variant="outline"
            >
              <ToggleGroupItem value="simplex" className="h-7 px-3 text-xs">{t('simplex')}</ToggleGroupItem>
              <ToggleGroupItem value="duplex" className="h-7 px-3 text-xs">{t('duplex')}</ToggleGroupItem>
            </ToggleGroup>
          </div>
        )}
      </div>

      {/* Device checklist: one machine per row (dk, 2026-12-13 — the two-column
          cards wrapped every name and badge in the narrow sidebar). */}
      <div className="grid gap-1.5" data-testid="device-list">
        {devices.map(d => {
          const effMode = resolveDeviceMode(d, deviceMode);
          const effMargins = d.modes?.[effMode] ?? { shortSideMargin: d.shortSideMargin, longSideMargin: d.longSideMargin };
          const on = selectedIds.includes(d.id);
          const meta = d.kind === 'offset'
            ? `${t('gripper').toLowerCase()} ${d.gripperMargin ?? 0} · ${t('gutter').toLowerCase()} ${d.productionGutter ?? 0} mm`
            : `${effMargins.shortSideMargin}/${effMargins.longSideMargin} mm`;
          return (
          <label
            key={d.id}
            className={`flex min-h-[44px] items-center gap-3 rounded-md border px-3 py-2 cursor-pointer transition-colors ${
              on ? 'border-primary bg-primary/5' : 'border-border hover:border-muted-foreground/30'
            }`}
            title={d.kind === 'offset' ? meta : `${t('margins')}: ${meta}`}
          >
            <Checkbox checked={on} onCheckedChange={() => toggleDevice(d.id)} />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{d.name}</span>
            {d.colorMode === 'mono' && (
              <span className="shrink-0 whitespace-nowrap rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">{t('mono')}</span>
            )}
            {d.modes && (
              <span className="shrink-0 whitespace-nowrap rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">{t(effMode as 'simplex' | 'duplex')}</span>
            )}
            <span className="shrink-0 whitespace-nowrap text-right font-mono text-xs tabular-nums text-muted-foreground">{meta}</span>
          </label>
          );
        })}
      </div>
    </div>
  );
};

export default DeviceSelector;
