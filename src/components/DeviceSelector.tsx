import { useState } from 'react';
import { Settings, Plus, Trash2, CheckSquare, Pencil, Check, X, Search } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PrintDevice, PaperSize } from '@/lib/types';
import { useLanguage } from '@/contexts/LanguageContext';

interface DeviceSelectorProps {
  devices: PrintDevice[];
  onDevicesChange: (d: PrintDevice[]) => void;
  selectedIds: string[];
  onSelectedChange: (ids: string[]) => void;
  paperSizes: PaperSize[];
  onPaperSizesChange: (ps: PaperSize[]) => void;
}

const DeviceSelector = ({
  devices, onDevicesChange, selectedIds, onSelectedChange,
  paperSizes, onPaperSizesChange
}: DeviceSelectorProps) => {
  const { t } = useLanguage();
  const [editOpen, setEditOpen] = useState(false);
  const [paperOpen, setPaperOpen] = useState(false);
  const [paperDeviceId, setPaperDeviceId] = useState<string | null>(null);
  const [newDevice, setNewDevice] = useState({ name: '', shortSideMargin: 4, longSideMargin: 4 });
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

  const addDevice = () => {
    if (!newDevice.name) return;
    const d: PrintDevice = { ...newDevice, id: crypto.randomUUID() };
    onDevicesChange([...devices, d]);
    setNewDevice({ name: '', shortSideMargin: 4, longSideMargin: 4 });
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
    if (!newPaper.name || !paperDeviceId) return;
    onPaperSizesChange([...paperSizes, {
      ...newPaper,
      id: crypto.randomUUID(),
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

  return (
    <div className="space-y-4">
      <div className="flex gap-2 mb-3">
        <Button variant="outline" size="sm" onClick={selectAll} className="gap-1.5">
          <CheckSquare className="h-3.5 w-3.5" />
          {t('selectAll')}
        </Button>
        <Dialog open={editOpen} onOpenChange={setEditOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm" className="gap-1.5">
              <Settings className="h-3.5 w-3.5" />
              {t('manageDevices')}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
            <DialogHeader><DialogTitle>{t('managePrintingDevices')}</DialogTitle></DialogHeader>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('name')}</TableHead>
                  <TableHead>{t('shortMargin')}</TableHead>
                  <TableHead>{t('longMargin')}</TableHead>
                  <TableHead>{t('papers')}</TableHead>
                  <TableHead className="w-10"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {devices.map(d => (
                  <TableRow key={d.id}>
                    <TableCell className="font-mono text-sm">{d.name}</TableCell>
                    <TableCell className="font-mono text-sm">{d.shortSideMargin} mm</TableCell>
                    <TableCell className="font-mono text-sm">{d.longSideMargin} mm</TableCell>
                    <TableCell>
                      <Button variant="link" size="sm" onClick={() => { setEditOpen(false); openPaperSizes(d.id); }}>
                        {paperSizes.filter(p => p.deviceId === d.id).length} {t('sizes')}
                      </Button>
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" onClick={() => removeDevice(d.id)}>
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="flex gap-2 mt-4">
              <Input placeholder={t('deviceName')} className="flex-1" value={newDevice.name} onChange={e => setNewDevice(p => ({ ...p, name: e.target.value }))} />
              <Input type="number" placeholder={t('short')} className="w-20" value={newDevice.shortSideMargin} onChange={e => setNewDevice(p => ({ ...p, shortSideMargin: +e.target.value }))} />
              <Input type="number" placeholder={t('long')} className="w-20" value={newDevice.longSideMargin} onChange={e => setNewDevice(p => ({ ...p, longSideMargin: +e.target.value }))} />
              <Button onClick={addDevice} size="icon"><Plus className="h-4 w-4" /></Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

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
            <Input placeholder={t('name')} className="flex-1" value={newPaper.name} onChange={e => setNewPaper(p => ({ ...p, name: e.target.value }))} />
            <Input type="number" placeholder={t('width')} className="w-20" value={newPaper.width} onChange={e => setNewPaper(p => ({ ...p, width: +e.target.value }))} />
            <Input type="number" placeholder={t('height')} className="w-20" value={newPaper.height} onChange={e => setNewPaper(p => ({ ...p, height: +e.target.value }))} />
            <Button onClick={addPaperSize} size="icon"><Plus className="h-4 w-4" /></Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Device checklist */}
      <div className="grid grid-cols-2 gap-2">
        {devices.map(d => (
          <label
            key={d.id}
            className={`flex items-center gap-3 rounded-lg border p-3 cursor-pointer transition-all ${
              selectedIds.includes(d.id) ? 'border-primary bg-primary/5' : 'border-border hover:border-muted-foreground/30'
            }`}
          >
            <Checkbox
              checked={selectedIds.includes(d.id)}
              onCheckedChange={() => toggleDevice(d.id)}
            />
            <div>
              <div className="text-sm font-medium">{d.name}</div>
              <div className="text-xs text-muted-foreground font-mono">
                {t('margins')}: {d.shortSideMargin}/{d.longSideMargin} mm
              </div>
            </div>
          </label>
        ))}
      </div>
    </div>
  );
};

export default DeviceSelector;
