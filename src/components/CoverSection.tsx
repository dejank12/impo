import { useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import NumberInput from '@/components/NumberInput';
import { useLanguage } from '@/contexts/LanguageContext';
import { Settings, RotateCcw } from 'lucide-react';
import { BindingType, CoverSettings } from '@/lib/types';
import { DEFAULT_COVER_SETTINGS, defaultFlapWidth } from '@/lib/calculations';

interface CoverSectionProps {
  enabled: boolean;
  onEnabledChange: (v: boolean) => void;
  lamination: number;
  onLaminationChange: (v: number) => void;
  binding: BindingType;
  settings: CoverSettings;
  onSettingsChange: (s: CoverSettings) => void;
  pdfWidth?: number;
}

const CoverSection = ({
  enabled, onEnabledChange, lamination, onLaminationChange,
  binding, settings, onSettingsChange, pdfWidth,
}: CoverSectionProps) => {
  const { t } = useLanguage();
  const D = DEFAULT_COVER_SETTINGS;
  const [settingsOpen, setSettingsOpen] = useState(false);

  const updatePerfect = (k: 'spineExtra' | 'flapWidth', v: number) =>
    onSettingsChange({ ...settings, perfect: { ...settings.perfect, [k]: v } });
  const toggleFlaps = (v: boolean) => {
    const current = settings.perfect ?? {};
    const seededFlap =
      v && current.flapWidth === undefined && pdfWidth
        ? defaultFlapWidth(pdfWidth)
        : current.flapWidth;
    onSettingsChange({
      ...settings,
      perfect: { ...current, flapsEnabled: v, flapWidth: seededFlap },
    });
    if (v) setSettingsOpen(true);
  };
  const updatePerfectSawing = (k: 'spineMultiplier' | 'spineExtra', v: number) =>
    onSettingsChange({ ...settings, perfectSawing: { ...settings.perfectSawing, [k]: v } });
  const updateHardcover = <K extends keyof NonNullable<CoverSettings['hardcover']>>(
    k: K,
    v: NonNullable<CoverSettings['hardcover']>[K]
  ) => onSettingsChange({ ...settings, hardcover: { ...settings.hardcover, [k]: v } });
  const spineType = settings.hardcover?.spineType ?? D.hardcover.spineType;
  const updateSpiral = (v: number) =>
    onSettingsChange({ ...settings, spiral: { spiralAddition: v } });

  const reset = () => {
    const next = { ...settings };
    if (binding === 'perfect') delete next.perfect;
    else if (binding === 'perfect-sawing') delete next.perfectSawing;
    else if (binding === 'hardcover') delete next.hardcover;
    else if (binding === 'spiral') delete next.spiral;
    onSettingsChange(next);
  };

  const hasOptions =
    binding === 'perfect' || binding === 'perfect-sawing' ||
    binding === 'hardcover' || binding === 'spiral';

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <Checkbox
          id="cover-calc"
          checked={enabled}
          onCheckedChange={v => onEnabledChange(!!v)}
        />
        <label htmlFor="cover-calc" className="text-sm font-medium cursor-pointer flex-1">
          {t('calculateCoverDimensions')}
        </label>
        <Popover open={settingsOpen} onOpenChange={setSettingsOpen}>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={t('coverSettingsTitle')}>
              <Settings className="h-4 w-4" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80" align="end">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-sm">{t('coverSettingsTitle')}</h4>
                {hasOptions && (
                  <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={reset}>
                    <RotateCcw className="h-3 w-3" />
                    {t('coverSettingsReset')}
                  </Button>
                )}
              </div>

              {!hasOptions && (
                <p className="text-xs text-muted-foreground">{t('coverSettingsNoOptions')}</p>
              )}

              {binding === 'perfect' && (
                <>
                  <NumberInput
                    label={t('settingSpineExtra')}
                    value={settings.perfect?.spineExtra ?? D.perfect.spineExtra}
                    onChange={v => updatePerfect('spineExtra', v)}
                    min={0} max={10} step={0.5}
                  />
                  {settings.perfect?.flapsEnabled && (
                    <NumberInput
                      label={t('settingFlapWidth')}
                      value={
                        settings.perfect?.flapWidth ??
                        (pdfWidth ? defaultFlapWidth(pdfWidth) : 0)
                      }
                      onChange={v => updatePerfect('flapWidth', v)}
                      min={0} max={200} step={5}
                    />
                  )}
                </>
              )}

              {binding === 'perfect-sawing' && (
                <>
                  <NumberInput
                    label={t('settingSpineMultiplier')}
                    value={settings.perfectSawing?.spineMultiplier ?? D.perfectSawing.spineMultiplier}
                    onChange={v => updatePerfectSawing('spineMultiplier', v)}
                    min={1} max={2} step={0.05}
                  />
                  <NumberInput
                    label={t('settingSpineExtra')}
                    value={settings.perfectSawing?.spineExtra ?? D.perfectSawing.spineExtra}
                    onChange={v => updatePerfectSawing('spineExtra', v)}
                    min={0} max={10} step={0.5}
                  />
                </>
              )}

              {binding === 'hardcover' && (
                <>
                  <div className="space-y-1.5">
                    <span className="text-sm font-medium">{t('hardcoverSpineType')}</span>
                    <RadioGroup
                      value={spineType}
                      onValueChange={v => updateHardcover('spineType', v as 'flat' | 'round')}
                      className="flex gap-4"
                    >
                      <div className="flex items-center gap-1.5">
                        <RadioGroupItem value="flat" id="hc-spine-flat" />
                        <Label htmlFor="hc-spine-flat" className="cursor-pointer">{t('spineFlat')}</Label>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <RadioGroupItem value="round" id="hc-spine-round" />
                        <Label htmlFor="hc-spine-round" className="cursor-pointer">{t('spineRound')}</Label>
                      </div>
                    </RadioGroup>
                  </div>
                  <NumberInput label={t('settingSpineAllowance')}
                    value={
                      spineType === 'round'
                        ? settings.hardcover?.roundExtra ?? D.hardcover.roundExtra
                        : settings.hardcover?.footExtra ?? D.hardcover.footExtra
                    }
                    onChange={v => updateHardcover(spineType === 'round' ? 'roundExtra' : 'footExtra', v)}
                    min={0} max={20} step={1} />
                  <NumberInput label={t('settingEdgeInset')}
                    value={settings.hardcover?.edgeInset ?? D.hardcover.edgeInset}
                    onChange={v => updateHardcover('edgeInset', v)} min={-20} max={20} step={1} />
                  <NumberInput label={t('settingWrap')}
                    value={settings.hardcover?.wrap ?? D.hardcover.wrap}
                    onChange={v => updateHardcover('wrap', v)} min={0} max={30} step={1} />
                  <NumberInput label={t('settingSpineMultiplier')}
                    value={settings.hardcover?.spineMultiplier ?? D.hardcover.spineMultiplier}
                    onChange={v => updateHardcover('spineMultiplier', v)} min={1} max={2} step={0.05} />
                  <NumberInput label={t('settingBoardMargin')}
                    value={settings.hardcover?.boardMargin ?? D.hardcover.boardMargin}
                    onChange={v => updateHardcover('boardMargin', v)} min={0} max={50} step={1} />
                  <NumberInput label={t('settingHeightExtra')}
                    value={settings.hardcover?.heightExtra ?? D.hardcover.heightExtra}
                    onChange={v => updateHardcover('heightExtra', v)} min={0} max={20} step={1} />
                </>
              )}

              {binding === 'spiral' && (
                <NumberInput
                  label={t('spiralAddition')}
                  value={settings.spiral?.spiralAddition ?? D.spiral.spiralAddition}
                  onChange={updateSpiral}
                  min={0} max={20} step={0.5}
                />
              )}
            </div>
          </PopoverContent>
        </Popover>
      </div>
      {enabled && (
        <>
          <NumberInput
            value={lamination}
            onChange={onLaminationChange}
            min={0}
            max={30}
            step={0.5}
            label={t('laminationMargin')}
          />
          {binding === 'perfect' && (
            <div className="flex items-center gap-3 pt-1">
              <Checkbox
                id="perfect-flaps-inline"
                checked={!!settings.perfect?.flapsEnabled}
                onCheckedChange={v => toggleFlaps(!!v)}
              />
              <label htmlFor="perfect-flaps-inline" className="text-sm cursor-pointer flex-1">
                {t('settingFlapsEnabled')}
                {settings.perfect?.flapsEnabled && (
                  <span className="ml-2 text-muted-foreground font-mono text-xs">
                    · {settings.perfect?.flapWidth ?? (pdfWidth ? defaultFlapWidth(pdfWidth) : 0)} mm
                  </span>
                )}
              </label>
              {settings.perfect?.flapsEnabled && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1 text-xs"
                  onClick={() => setSettingsOpen(true)}
                >
                  <Settings className="h-3 w-3" />
                  {t('settingFlapWidth')}
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default CoverSection;
