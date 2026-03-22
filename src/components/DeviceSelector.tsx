import { useState } from 'react';
import { Settings, Plus, Trash2, CheckSquare } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PrintDevice, PaperSize } from '@/lib/types';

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
  const [editOpen, setEditOpen] = useState(false);
  const [paperOpen, setPaperOpen] = useState(false);
  const [paperDeviceId, setPaperDeviceId] = useState<string | null>(null);
  const [newDevice, setNewDevice] = useState({ name: '', shortSideMargin: 4, longSideMargin: 4 });
  const [newPaper, setNewPaper] = useState({ name: '', width: 320, height: 450 });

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

  const devicePapers = paperDeviceId ? paperSizes.filter(p => p.deviceId === paperDeviceId) : [];
  const paperDeviceName = paperDeviceId ? devices.find(d => d.id === paperDeviceId)?.name : '';

  return (
    <div className="space-y-4">
      <div className="flex gap-2 mb-3">
        <Button variant="outline" size="sm" onClick={selectAll} className="gap-1.5">
          <CheckSquare className="h-3.5 w-3.5" />
          Select all
        </Button>
        <Dialog open={editOpen} onOpenChange={setEditOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm" className="gap-1.5">
              <Settings className="h-3.5 w-3.5" />
              Manage devices
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Manage printing devices</DialogTitle></DialogHeader>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Short margin</TableHead>
                  <TableHead>Long margin</TableHead>
                  <TableHead>Papers</TableHead>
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
                        {paperSizes.filter(p => p.deviceId === d.id).length} sizes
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
              <Input placeholder="Device name" className="flex-1" value={newDevice.name} onChange={e => setNewDevice(p => ({ ...p, name: e.target.value }))} />
              <Input type="number" placeholder="Short" className="w-20" value={newDevice.shortSideMargin} onChange={e => setNewDevice(p => ({ ...p, shortSideMargin: +e.target.value }))} />
              <Input type="number" placeholder="Long" className="w-20" value={newDevice.longSideMargin} onChange={e => setNewDevice(p => ({ ...p, longSideMargin: +e.target.value }))} />
              <Button onClick={addDevice} size="icon"><Plus className="h-4 w-4" /></Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Device paper sizes dialog */}
      <Dialog open={paperOpen} onOpenChange={setPaperOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Paper sizes — {paperDeviceName}</DialogTitle></DialogHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Width</TableHead>
                <TableHead>Height</TableHead>
                <TableHead className="w-10"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {devicePapers.map(p => (
                <TableRow key={p.id}>
                  <TableCell className="font-mono text-sm">{p.name}</TableCell>
                  <TableCell className="font-mono text-sm">{p.width} mm</TableCell>
                  <TableCell className="font-mono text-sm">{p.height} mm</TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" onClick={() => removePaperSize(p.id)}>
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="flex gap-2 mt-4">
            <Input placeholder="Name" className="flex-1" value={newPaper.name} onChange={e => setNewPaper(p => ({ ...p, name: e.target.value }))} />
            <Input type="number" placeholder="Width" className="w-20" value={newPaper.width} onChange={e => setNewPaper(p => ({ ...p, width: +e.target.value }))} />
            <Input type="number" placeholder="Height" className="w-20" value={newPaper.height} onChange={e => setNewPaper(p => ({ ...p, height: +e.target.value }))} />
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
                margins: {d.shortSideMargin}/{d.longSideMargin} mm
              </div>
            </div>
          </label>
        ))}
      </div>
    </div>
  );
};

export default DeviceSelector;
