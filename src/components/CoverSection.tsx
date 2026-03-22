import { useState } from 'react';
import { Settings, Plus, Trash2 } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PaperType } from '@/lib/types';

interface CoverSectionProps {
  enabled: boolean;
  onEnabledChange: (v: boolean) => void;
  papers: PaperType[];
  onPapersChange: (p: PaperType[]) => void;
  selectedPaperId: string;
  onSelectedPaperChange: (id: string) => void;
}

const CoverSection = ({
  enabled, onEnabledChange, papers, onPapersChange, selectedPaperId, onSelectedPaperChange
}: CoverSectionProps) => {
  const [editOpen, setEditOpen] = useState(false);
  const [newPaper, setNewPaper] = useState<Omit<PaperType, 'id'>>({ name: '', weight: 80, thickness: 0.1 });

  const addPaper = () => {
    if (!newPaper.name) return;
    onPapersChange([...papers, { ...newPaper, id: crypto.randomUUID() }]);
    setNewPaper({ name: '', weight: 80, thickness: 0.1 });
  };

  const removePaper = (id: string) => onPapersChange(papers.filter(p => p.id !== id));

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Checkbox
          id="cover-calc"
          checked={enabled}
          onCheckedChange={v => onEnabledChange(!!v)}
        />
        <label htmlFor="cover-calc" className="text-sm font-medium cursor-pointer">
          Calculate cover dimensions
        </label>
      </div>

      {enabled && (
        <div className="flex items-end gap-3 pl-7">
          <div className="flex-1">
            <label className="text-xs text-muted-foreground mb-1 block">Paper type</label>
            <Select value={selectedPaperId} onValueChange={onSelectedPaperChange}>
              <SelectTrigger>
                <SelectValue placeholder="Select paper" />
              </SelectTrigger>
              <SelectContent>
                {papers.map(p => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name} — {p.weight}gsm ({p.thickness}mm)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Dialog open={editOpen} onOpenChange={setEditOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="icon"><Settings className="h-4 w-4" /></Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Manage paper types</DialogTitle>
              </DialogHeader>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Weight</TableHead>
                    <TableHead>Thickness</TableHead>
                    <TableHead className="w-10"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {papers.map(p => (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono text-sm">{p.name}</TableCell>
                      <TableCell className="font-mono text-sm">{p.weight} gsm</TableCell>
                      <TableCell className="font-mono text-sm">{p.thickness} mm</TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon" onClick={() => removePaper(p.id)}>
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="flex gap-2 mt-4">
                <Input
                  placeholder="Name"
                  value={newPaper.name}
                  onChange={e => setNewPaper(p => ({ ...p, name: e.target.value }))}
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
      )}
    </div>
  );
};

export default CoverSection;
