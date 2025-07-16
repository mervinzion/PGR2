"use client";
import React, { useRef } from 'react';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { X } from 'lucide-react';

// Types
export type Tool = 'magic-fill' | 'enhance' | 'colorize' | 'create';
export type Quality = 'fast' | 'quality';

export type ToolParams = {
  seed: string;
  aspectRatio: string;
  outputFormat: string;
  safetyTolerance: number;
  promptUpsampling: boolean;
  gfpganVersion: string;
  scale: number;
  ddColorModelSize: string;
  colorizeMode: string;
  colorizeClasses: string;
  ideogramAspectRatio: string;
  resolution: string;
  styleType: string;
  magicPrompt: string;
  styleReferenceImages: string[];
  imagenAspectRatio: string;
  imagenSafety: string;
  imagenOutputFormat: string;
};

interface ToolOptionsPanelProps {
  activeTool: Tool;
  prompt: string;
  setPrompt: (value: string) => void;
  quality: Quality;
  setQuality: (value: Quality) => void;
  params: ToolParams;
  setParams: (params: ToolParams) => void;
}

const OptionSection = ({ title, description, children }: { title: string, description?: string, children: React.ReactNode }) => (
  <div className="grid gap-2">
    <Label className="text-sm font-medium">{title}</Label>
    {children}
    {description && <p className="text-xs text-muted-foreground">{description}</p>}
  </div>
);

export const ToolOptionsPanel = ({
  activeTool,
  prompt,
  setPrompt,
  quality,
  setQuality,
  params,
  setParams,
}: ToolOptionsPanelProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const setParam = (key: keyof ToolParams, value: any) => {
    setParams({ ...params, [key]: value });
  };

  const handleSeedChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (value === '' || /^\d+$/.test(value)) {
      setParam('seed', value);
    }
  };

  const handleImageSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      const files = Array.from(event.target.files);
      const newImageUrls = files.map(file => URL.createObjectURL(file));
      const updatedImages = [...params.styleReferenceImages, ...newImageUrls];
      setParam('styleReferenceImages', updatedImages);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleRemoveImage = (urlToRemove: string) => {
    const updatedImages = params.styleReferenceImages.filter(url => url !== urlToRemove);
    setParam('styleReferenceImages', updatedImages);
    URL.revokeObjectURL(urlToRemove);
  };

  const renderEngineControls = () => {
    switch (activeTool) {
      case 'magic-fill':
        const fluxRatios = ['match_input_image', '1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '4:5', '5:4', '21:9', '9:21', '2:1', '1:2'];
        return (
          <>
            <OptionSection title="Prompt" description="Instruction on how to edit the image.">
              <Textarea placeholder="e.g., 'a field of wildflowers'" value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={4} />
            </OptionSection>
            <OptionSection title="Aspect Ratio" description="Aspect ratio of the generated image.">
              <Select value={params.aspectRatio} onValueChange={(v) => setParam('aspectRatio', v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{fluxRatios.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
              </Select>
            </OptionSection>
            <OptionSection title="Prompt Upsampling" description="Automatic prompt improvement.">
              <div className="flex items-center space-x-2">
                <Switch id="mf-upsample" checked={params.promptUpsampling} onCheckedChange={(v) => setParam('promptUpsampling', v)} />
                <Label htmlFor="mf-upsample">{params.promptUpsampling ? 'On' : 'Off'}</Label>
              </div>
            </OptionSection>
            <OptionSection title="Seed" description="Random seed for reproducible generation.">
              <Input type="text" inputMode="numeric" placeholder="Leave empty for random" value={params.seed} onChange={handleSeedChange} />
            </OptionSection>
            <OptionSection title="Output Format">
              <Select value={params.outputFormat} onValueChange={(v) => setParam('outputFormat', v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="png">PNG</SelectItem>
                  <SelectItem value="jpg">JPG</SelectItem>
                </SelectContent>
              </Select>
            </OptionSection>
            <OptionSection title={`Safety Tolerance: ${params.safetyTolerance}`} description="0 is most strict, 6 is most permissive.">
              <Slider value={[params.safetyTolerance]} onValueChange={(v) => setParam('safetyTolerance', v[0])} min={0} max={6} step={1} />
            </OptionSection>
          </>
        );
      case 'enhance':
        if (quality === 'fast') {
          return (
            <>
              <OptionSection title="GFPGAN Version" description="v1.4 offers more details and better identity.">
                <Select value={params.gfpganVersion} onValueChange={(v) => setParam('gfpganVersion', v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="v1.4">v1.4</SelectItem>
                    <SelectItem value="v1.3">v1.3</SelectItem>
                    <SelectItem value="v1.2">v1.2</SelectItem>
                    <SelectItem value="RestoreFormer">RestoreFormer</SelectItem>
                  </SelectContent>
                </Select>
              </OptionSection>
              <OptionSection title={`Rescaling Factor: ${params.scale}x`} description="The final resolution of the upscaled image.">
                <Slider value={[params.scale]} onValueChange={(v) => setParam('scale', v[0])} min={1} max={4} step={0.5} />
              </OptionSection>
            </>
          );
        } else {
          return (
            <>
              <OptionSection title="Seed" description="Random seed for reproducible generation.">
                <Input type="text" inputMode="numeric" placeholder="Leave empty for random" value={params.seed} onChange={handleSeedChange} />
              </OptionSection>
              <OptionSection title="Output Format">
                <Select value={params.outputFormat} onValueChange={(v) => setParam('outputFormat', v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="png">PNG</SelectItem>
                    <SelectItem value="jpg">JPG</SelectItem>
                  </SelectContent>
                </Select>
              </OptionSection>
              <OptionSection title={`Safety Tolerance: ${params.safetyTolerance}`}>
                <Slider value={[params.safetyTolerance]} onValueChange={(v) => setParam('safetyTolerance', v[0])} min={0} max={6} step={1} />
              </OptionSection>
            </>
          );
        }
      case 'colorize':
        if (quality === 'fast') {
          return (
            <OptionSection title="Model Size" description="Choose the colorization model size.">
              <ToggleGroup type="single" value={params.ddColorModelSize} onValueChange={(v) => v && setParam('ddColorModelSize', v)} className="w-full">
                <ToggleGroupItem value="tiny" className="w-full">Tiny</ToggleGroupItem>
                <ToggleGroupItem value="large" className="w-full">Large</ToggleGroupItem>
              </ToggleGroup>
            </OptionSection>
          );
        } else {
          return (
            <>
              <OptionSection title="Colorization Mode">
                <Select value={params.colorizeMode} onValueChange={(v) => setParam('colorizeMode', v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Real Gray Colorization">Real Gray Colorization</SelectItem>
                    <SelectItem value="Multi-modal class vector c">Multi-modal class vector</SelectItem>
                  </SelectContent>
                </Select>
              </OptionSection>
              {params.colorizeMode === 'Multi-modal class vector c' && (
                <OptionSection title="Classes" description="Specify classes for Multi-modal mode, separated by spaces.">
                  <Input value={params.colorizeClasses} onChange={(e) => setParam('colorizeClasses', e.target.value)} placeholder="e.g., 88 207" />
                </OptionSection>
              )}
            </>
          );
        }
      case 'create':
        if (quality === 'fast') {
          const ideogramRatios = ['1:1', '16:9', '9:16', '10:16', '16:10', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '1:2', '2:1', '1:3', '3:1'];
          const resolutions = ["None", "512x1536", "576x1408", "576x1472", "576x1536", "640x1344", "640x1408", "640x1472", "640x1536", "704x1152", "704x1216", "704x1280", "704x1344", "704x1408", "704x1472", "736x1312", "768x1088", "768x1216", "768x1280", "768x1344", "800x1280", "832x960", "832x1024", "832x1088", "832x1152", "832x1216", "832x1248", "864x1152", "896x960", "896x1024", "896x1088", "896x1120", "896x1152", "960x832", "960x896", "960x1024", "960x1088", "1024x832", "1024x896", "1024x960", "1024x1024", "1088x768", "1088x832", "1088x896", "1088x960", "1120x896", "1152x704", "1152x832", "1152x864", "1152x896", "1216x704", "1216x768", "1216x832", "1248x832", "1280x704", "1280x768", "1280x800", "1312x736", "1344x640", "1344x704", "1344x768", "1408x576", "1408x640", "1408x704", "1472x576", "1472x640", "1472x704", "1536x512", "1536x576", "1536x640"];
          return (
            <>
              <OptionSection title="Prompt">
                <Textarea placeholder="A photorealistic portrait..." value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={5} />
              </OptionSection>
              <OptionSection title="Aspect Ratio" description="Ignored if a resolution is chosen.">
                <Select value={params.ideogramAspectRatio} onValueChange={(v) => setParam('ideogramAspectRatio', v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{ideogramRatios.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                </Select>
              </OptionSection>
              <OptionSection title="Resolution" description="Overrides aspect ratio.">
                <Select value={params.resolution} onValueChange={(v) => setParam('resolution', v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent className="max-h-60">{resolutions.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                </Select>
              </OptionSection>
              <OptionSection title="Style Type" description="Define the specific aesthetic of the image.">
                <Select value={params.styleType} onValueChange={(v) => setParam('styleType', v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="None">None</SelectItem>
                    <SelectItem value="Auto">Auto</SelectItem>
                    <SelectItem value="General">General</SelectItem>
                    <SelectItem value="Realistic">Realistic</SelectItem>
                    <SelectItem value="Design">Design</SelectItem>
                  </SelectContent>
                </Select>
              </OptionSection>
              <OptionSection title="Magic Prompt" description="Interprets and optimizes your prompt.">
                <Select value={params.magicPrompt} onValueChange={(v) => setParam('magicPrompt', v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Auto">Auto</SelectItem>
                    <SelectItem value="On">On</SelectItem>
                    <SelectItem value="Off">Off</SelectItem>
                  </SelectContent>
                </Select>
              </OptionSection>
              <OptionSection title="Style Reference Images" description="Use images as style references.">
                <div className="flex flex-wrap gap-2">
                  {params.styleReferenceImages.map((url) => (
                    <div key={url} className="relative w-16 h-16">
                      <img src={url} alt="Style reference" className="w-full h-full object-cover rounded-md" />
                      <button onClick={() => handleRemoveImage(url)} className="absolute top-0 right-0 -mt-1 -mr-1 bg-gray-800 text-white rounded-full p-0.5" aria-label="Remove image">
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
                <input type="file" ref={fileInputRef} onChange={handleImageSelect} accept="image/*" multiple className="hidden" />
                <Button onClick={() => fileInputRef.current?.click()} variant="outline">Add Style Image</Button>
              </OptionSection>
              <OptionSection title="Seed" description="Random seed for reproducible generation.">
                <Input type="text" inputMode="numeric" placeholder="Leave empty for random" value={params.seed} onChange={handleSeedChange} />
              </OptionSection>
            </>
          );
        } else {
          const imagenRatios = ['1:1', '9:16', '16:9', '3:4', '4:3'];
          return (
            <>
              <OptionSection title="Prompt">
                <Textarea placeholder="A photorealistic portrait..." value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={5} />
              </OptionSection>
              <OptionSection title="Aspect Ratio">
                <Select value={params.imagenAspectRatio} onValueChange={(v) => setParam('imagenAspectRatio', v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{imagenRatios.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                </Select>
              </OptionSection>
              <OptionSection title="Output Format">
                <Select value={params.imagenOutputFormat} onValueChange={(v) => setParam('imagenOutputFormat', v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="jpg">JPG</SelectItem>
                    <SelectItem value="png">PNG</SelectItem>
                  </SelectContent>
                </Select>
              </OptionSection>
              <OptionSection title="Safety Filter Level" description="Permissive is recommended for most creative uses.">
                <Select value={params.imagenSafety} onValueChange={(v) => setParam('imagenSafety', v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="block_low_and_above">Strict</SelectItem>
                    <SelectItem value="block_medium_and_above">Medium</SelectItem>
                    <SelectItem value="block_only_high">Permissive</SelectItem>
                  </SelectContent>
                </Select>
              </OptionSection>
            </>
          );
        }
      default:
        return null;
    }
  };

  const engineLabels = {
    'magic-fill': { fast: 'Fast (Flux Max)', quality: 'Pro (Flux Pro)' },
    'enhance': { fast: 'Fast (GFPGAN)', quality: 'Quality (Restore)' },
    'colorize': { fast: 'Fast (DDColor)', quality: 'Advanced (BigColor)' },
    'create': { fast: 'Fast (Ideogram v3)', quality: 'Pro (Imagen-4 Ultra)' }
  };

  return (
    <div className="space-y-4">
      <OptionSection title="Model Engine" description="Choose the underlying AI for this task.">
        <ToggleGroup type="single" value={quality} onValueChange={(v) => v && setQuality(v as Quality)} className="w-full">
          <ToggleGroupItem value="fast" className="w-full">{engineLabels[activeTool].fast}</ToggleGroupItem>
          <ToggleGroupItem value="quality" className="w-full">{engineLabels[activeTool].quality}</ToggleGroupItem>
        </ToggleGroup>
      </OptionSection>
      <Separator />
      <div className="space-y-6 pt-2">{renderEngineControls()}</div>
    </div>
  );
};
