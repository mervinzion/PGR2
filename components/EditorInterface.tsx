"use client";

import React, { useState, useRef, useEffect } from "react";
import { cn } from "@/lib/utils";
import { useMounted } from "@/lib/hooks/use-mounted";
import { useAuth } from "@/contexts/auth-context"; // Correctly typed Auth hook

// UI Components
import { FileUpload } from "@/components/ui/file-upload";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { ToolOptionsPanel, Tool, Quality, ToolParams } from '@/components/tool-options-panel';
import { Separator } from "@/components/ui/separator";
// Icons
import { Moon, Sun, Headset, Coins, Undo2, Redo2, ZoomIn, ZoomOut, X, Wand2, Sparkles, Palette, PlusSquare, HelpCircle, Loader2 } from "lucide-react";
import { useTheme } from "next-themes";

const initialParams: ToolParams = {
  seed: "",
  aspectRatio: 'match_input_image',
  outputFormat: 'png',
  safetyTolerance: 2,
  promptUpsampling: false,
  gfpganVersion: 'v1.4',
  scale: 2,
  ddColorModelSize: 'large',
  colorizeMode: 'Real Gray Colorization',
  colorizeClasses: "88",
  ideogramAspectRatio: '1:1',
  resolution: "None",
  styleType: 'Auto',
  magicPrompt: 'Auto',
  styleReferenceImages: [],
  imagenAspectRatio: '1:1',
  imagenSafety: 'block_only_high',
  imagenOutputFormat: 'jpg',
};

type ImageTab = {
  id: number;
  name: string;
  currentImageSrc: string[];
  past: string[][];
  future: string[][];
  prompt?: string;
  quality?: Quality;
  params: ToolParams;
};

const tools: { id: Tool, label: string, icon: React.ElementType }[] = [
  { id: 'magic-fill', label: 'Magic Fill', icon: Wand2 },
  { id: 'enhance', label: 'Enhance', icon: Sparkles },
  { id: 'colorize', label: 'Colorize', icon: Palette },
  { id: 'create', label: 'Create', icon: PlusSquare },
];

const blobUrlToDataUrl = (blobUrl: string): Promise<string> => {
  return new Promise(async (resolve, reject) => {
    try {
      const response = await fetch(blobUrl);
      if (!response.ok) reject(new Error(`Failed to fetch blob: ${response.statusText}`));
      const blob = await response.blob();
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    } catch (error) {
      reject(error);
    }
  });
};

export function EditorInterface() {
  const isMounted = useMounted();
  const { user, logout } = useAuth(); // This will now be correctly typed
  const { setTheme, theme } = useTheme();

  const [editingTabs, setEditingTabs] = useState<ImageTab[]>([]);
  const [activeEditingTabId, setActiveEditingTabId] = useState<number | null>(null);
  const [creationTabs, setCreationTabs] = useState<ImageTab[]>([]);
  const [activeCreationTabId, setActiveCreationTabId] = useState<number | null>(null);
  const nextId = useRef(1);
  const [zoom, setZoom] = useState(1);
  const [tabToClose, setTabToClose] = useState<{ id: number; type: 'edit' | 'create' } | null>(null);
  const [activeTool, setActiveTool] = useState<Tool>('create');
  const [prompt, setPrompt] = useState("");
  const [quality, setQuality] = useState<Quality>('quality');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [startPoint, setStartPoint] = useState({ x: 0, y: 0 });
  const canvasRef = useRef<HTMLDivElement>(null);
  const isCreateMode = activeTool === 'create';
  const activeTabs = isCreateMode ? creationTabs : editingTabs;
  const activeTabId = isCreateMode ? activeCreationTabId : activeEditingTabId;
  const setTabs = isCreateMode ? setCreationTabs : setEditingTabs;
  const activeData = activeTabs.find((tab) => tab.id === activeTabId);
  const activeToolData = tools.find(t => t.id === activeTool);

  useEffect(() => {
    setPanOffset({ x: 0, y: 0 });
    setZoom(1);
  }, [activeTabId]);

  useEffect(() => {
    setPrompt(activeData?.prompt || "");
    setQuality(activeData?.quality || 'quality');
  }, [activeData]);

  useEffect(() => {
    const allUrls = [...editingTabs, ...creationTabs].flatMap(tab => tab.params.styleReferenceImages);
    return () => {
      allUrls.forEach(url => URL.revokeObjectURL(url));
    };
  }, [editingTabs, creationTabs]);

  const updateActiveTabData = (data: Partial<ImageTab>) => {
    if (!activeTabId) return;
    setTabs(tabs => tabs.map(tab => tab.id === activeTabId ? { ...tab, ...data } : tab));
  };

  const handlePromptChange = (newPrompt: string) => {
    setPrompt(newPrompt);
    updateActiveTabData({ prompt: newPrompt });
  };

  const handleQualityChange = (newQuality: Quality) => {
    setQuality(newQuality);
    updateActiveTabData({ quality: newQuality });
  };

  const handleParamsChange = (newParams: ToolParams) => {
    updateActiveTabData({ params: newParams });
  };

  const handleFileUpload = (files: File[]) => {
    if (files.length === 0) return;
    const file = files[0];
    const imageSrc = URL.createObjectURL(file);
    const newTab: ImageTab = {
      id: nextId.current++,
      name: file.name.length > 20 ? `${file.name.substring(0, 17)}...` : file.name,
      currentImageSrc: [imageSrc],
      past: [],
      future: [],
      prompt: "",
      quality: quality,
      params: initialParams,
    };
    setEditingTabs((prev) => [...prev, newTab]);
    setActiveEditingTabId(newTab.id);
  };

  const confirmCloseTab = () => {
    if (!tabToClose) return;
    const tabData = (tabToClose.type === 'edit' ? editingTabs : creationTabs).find(t => t.id === tabToClose.id);
    if (tabData && tabData.params.styleReferenceImages.length > 0) {
        tabData.params.styleReferenceImages.forEach(url => URL.revokeObjectURL(url));
    }
    const setTabs = tabToClose.type === 'edit' ? setEditingTabs : setCreationTabs;
    const setActiveTab = tabToClose.type === 'edit' ? setActiveEditingTabId : setActiveCreationTabId;
    const activeId = tabToClose.type === 'edit' ? activeEditingTabId : activeCreationTabId;
    setTabs(tabs => {
      const remaining = tabs.filter(tab => tab.id !== tabToClose.id);
      if (activeId === tabToClose.id) {
        setActiveTab(remaining.length > 0 ? remaining[0].id : null);
      }
      return remaining;
    });
    setTabToClose(null);
  };

  const handleApply = async () => {
    if (!activeData && !isCreateMode) {
        alert("Error: No active tab data found.");
        return;
    }
    setIsGenerating(true);
    setGenerationError(null);
    const currentPrompt = activeData?.prompt || prompt;
    const currentQuality = activeData?.quality || quality;
    const currentParams = activeData?.params || initialParams;
    try {
      let response: Response;
      if (isCreateMode) {
        let endpoint = '';
        let payload: any = {};
        if (currentQuality === 'fast') {
          endpoint = '/api/create/ideogram';
          const styleReferenceDataUrls = await Promise.all(currentParams.styleReferenceImages.map(blobUrlToDataUrl));
          payload = { prompt: currentPrompt, ideogramAspectRatio: currentParams.ideogramAspectRatio, resolution: currentParams.resolution, styleType: currentParams.styleType, magicPrompt: currentParams.magicPrompt, seed: currentParams.seed, styleReferenceImages: styleReferenceDataUrls };
        } else {
          endpoint = '/api/create';
          payload = { prompt: currentPrompt, imagenAspectRatio: currentParams.imagenAspectRatio, imagenOutputFormat: currentParams.imagenOutputFormat, imagenSafety: currentParams.imagenSafety };
        }
        response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        if (!response.ok) { const e = await response.json(); throw new Error(e.details || 'Failed to generate image.'); }
        const imageBlob = await response.blob();
        const imageUrl = URL.createObjectURL(imageBlob);
        const newCreation: ImageTab = { id: nextId.current++, name: `Image ${creationTabs.length + 1}`, currentImageSrc: [imageUrl], past: [], future: [], prompt: currentPrompt, quality: currentQuality, params: currentParams };
        setCreationTabs(prev => [...prev, newCreation]);
        setActiveCreationTabId(newCreation.id);
      } else if (activeData) {
        const sourceImage = activeData.currentImageSrc[0];
        if (!sourceImage) throw new Error("No source image found to apply edits.");
        const sourceDataUrl = await blobUrlToDataUrl(sourceImage);
        let newImageSrcs: string[] = [];
        switch (activeTool) {
          case 'magic-fill':
            {
              let endpoint = '';
              if (currentQuality === 'fast') {
                endpoint = '/api/magic-fill/max';
              } else {
                endpoint = '/api/magic-fill';
              }
              response = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  image: sourceDataUrl, prompt: currentPrompt,
                  aspectRatio: currentParams.aspectRatio, outputFormat: currentParams.outputFormat,
                  seed: currentParams.seed, promptUpsampling: currentParams.promptUpsampling,
                  safetyTolerance: currentParams.safetyTolerance,
                })
              });
            }
            if (!response.ok) { const e = await response.json(); throw new Error(e.details || 'Failed to apply Magic Fill.'); }
            const blob = await response.blob();
            newImageSrcs = [URL.createObjectURL(blob)];
            break;

          case 'colorize':
            if (currentQuality === 'fast') {
              response = await fetch('/api/colorize', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: sourceDataUrl, model_size: currentParams.ddColorModelSize }) });
              if (!response.ok) { const e = await response.json(); throw new Error(e.details); }
              const blob = await response.blob();
              newImageSrcs = [URL.createObjectURL(blob)];
            } else {
              response = await fetch('/api/colorize/bigcolor', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: sourceDataUrl, mode: currentParams.colorizeMode, classes: currentParams.colorizeClasses }) });
              if (!response.ok) { const e = await response.json(); throw new Error(e.details); }
              newImageSrcs = await response.json();
            }
            break;
          case 'enhance':
            if (currentQuality === 'fast') {
              response = await fetch('/api/enhance', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  image: sourceDataUrl,
                  scale: currentParams.scale,
                  gfpganVersion: currentParams.gfpganVersion
                })
              });
              if (!response.ok) { const e = await response.json(); throw new Error(e.details || 'Failed to enhance image (Fast).');}
              const blob = await response.blob();
              newImageSrcs = [URL.createObjectURL(blob)];
            } else {
              response = await fetch('/api/enhance/flux-restore', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  image: sourceDataUrl,
                  outputFormat: currentParams.outputFormat,
                  safetyTolerance: currentParams.safetyTolerance,
                  seed: currentParams.seed
                })
              });
              if (!response.ok) { const e = await response.json(); throw new Error(e.details || 'Failed to enhance image (Quality).');}
              const blob = await response.blob();
              newImageSrcs = [URL.createObjectURL(blob)];
            }
            break;
          default:
            newImageSrcs = ["https://placehold.co/1024x1024/94a3b8/FFFFFF?text=Edited+Image"];
            break;
        }
        if (newImageSrcs.length > 0) {
          setEditingTabs(tabs => tabs.map(tab => tab.id === activeData.id ? { ...tab, past: [...tab.past, tab.currentImageSrc], currentImageSrc: newImageSrcs, future: [], prompt: currentPrompt, quality: currentQuality, params: currentParams } : tab));
        }
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "An unknown error occurred during the operation.";
      console.error("Operation failed:", error);
      setGenerationError(errorMessage);
      alert(`Error: ${errorMessage}`);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownload = () => {
    if (!activeData || activeData.currentImageSrc.length === 0) return;
    const promptText = activeData.prompt || 'pgr2-image';
    const sanitizedPrompt = promptText.replace(/[^a-z0-9]/gi, '_').slice(0, 50);
    activeData.currentImageSrc.forEach((src, index) => {
      const link = document.createElement('a');
      link.href = src;
      let fileExtension = 'png';
      if (isCreateMode && activeData.quality === 'quality') {
        fileExtension = activeData.params.imagenOutputFormat || 'jpg';
      }
      const fileName = activeData.currentImageSrc.length > 1 ? `${sanitizedPrompt}_${index + 1}.${fileExtension}` : `${sanitizedPrompt}.${fileExtension}`;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    });
  };

  const handleUndo = () => {
    if (!activeData || isCreateMode || activeData.past.length === 0) return;
    const previousState = activeData.past[activeData.past.length - 1];
    setEditingTabs(tabs => tabs.map(tab => tab.id === activeData.id ? { ...tab, past: tab.past.slice(0, -1), future: [tab.currentImageSrc, ...tab.future], currentImageSrc: previousState } : tab));
  };

  const handleRedo = () => {
      if (!activeData || isCreateMode || activeData.future.length === 0) return;
      const nextState = activeData.future[0];
      setEditingTabs(tabs => tabs.map(tab => tab.id === activeData.id ? { ...tab, past: [...tab.past, tab.currentImageSrc], future: tab.future.slice(1), currentImageSrc: nextState } : tab));
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!activeData || activeData.currentImageSrc.length > 1 || zoom <= 1) return;
    e.preventDefault();
    setIsPanning(true);
    setStartPoint({ x: e.clientX - panOffset.x, y: e.clientY - panOffset.y });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isPanning || !canvasRef.current) return;
    e.preventDefault();
    const x = e.clientX - startPoint.x;
    const y = e.clientY - startPoint.y;
    setPanOffset({ x, y });
  };

  const handleMouseUpOrLeave = () => setIsPanning(false);

  if (!isMounted) return null;

  const renderCanvasContent = () => {
    if (isGenerating) {
      const baseImageSrc = !isCreateMode && activeData ? activeData.currentImageSrc[0] : null;
      return (
        <div className="relative w-full h-full flex items-center justify-center">
          {baseImageSrc && <img src={baseImageSrc} alt="processing" className="max-w-full max-h-full object-contain opacity-30" />}
          <div className="absolute flex flex-col items-center justify-center text-center text-muted-foreground p-8 bg-background/50 rounded-lg">
            <Loader2 size={64} className="mb-4 animate-spin" />
            <h2 className="text-2xl font-semibold text-foreground">{isCreateMode ? 'Creating your image...' : 'Applying Edits...'}</h2>
            <p className="mt-2 max-w-sm">Please wait, this may take a moment.</p>
          </div>
        </div>
      );
    }
    if (activeData && activeData.currentImageSrc.length > 0) {
      const sources = activeData.currentImageSrc;
      return (
        <div
          style={{ transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoom})`, transition: isPanning ? 'none' : 'transform 0.2s' }}
          className="w-full h-full flex items-center justify-center"
        >
          {sources.length > 1 ? (
            <div className="grid grid-cols-2 gap-4 p-4 max-w-full max-h-full overflow-auto">
              {sources.map((src, index) => (
                <img key={index} src={src} alt={`${activeData.name} - option ${index + 1}`} className="w-full h-full object-contain shadow-md rounded-md" />
              ))}
            </div>
          ) : (
            <img src={sources[0]} alt={activeData.name} className="w-full h-full object-contain shadow-md" />
          )}
        </div>
      );
    }
    if (isCreateMode) {
      return <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground p-8"><PlusSquare size={64} className="mb-4" /><h2 className="text-2xl font-semibold text-foreground">Create New Image</h2><p className="mt-2 max-w-sm">Use the options panel to describe your vision.</p></div>;
    }
    return <FileUpload onChange={handleFileUpload} />;
  };

  const getIsActionButtonDisabled = () => {
    if (isGenerating) return true;
    if (isCreateMode) {
        return prompt.trim() === '';
    }
    if (!activeData || activeData.currentImageSrc.length === 0) {
        return true;
    }
    if (activeTool === 'magic-fill' && prompt.trim() === '') {
        return true;
    }
    return false;
  };

  const isActionButtonDisabled = getIsActionButtonDisabled();

  const TabBar = () => {
    const tabs = isCreateMode ? creationTabs : editingTabs;
    const activeTabId = isCreateMode ? activeCreationTabId : activeEditingTabId;
    const setActiveTab = isCreateMode ? setActiveCreationTabId : setActiveEditingTabId;
    const closeType = isCreateMode ? 'create' : 'edit';
    return (
      <div className="h-12 border-b flex items-end px-2 shrink-0 overflow-x-auto">
        {tabs.map((tab) => (
          <div key={tab.id} onClick={() => setActiveTab(tab.id)} className={cn("flex items-center gap-2 px-4 py-2 cursor-pointer border-x border-t rounded-t-md text-sm shrink-0", activeTabId === tab.id ? 'bg-background border-b-background -mb-px font-semibold text-foreground' : 'border-transparent text-muted-foreground hover:bg-muted/40')}>
              {tab.name}
              <button onClick={(e) => { e.stopPropagation(); setTabToClose({ id: tab.id, type: closeType }); }} className="rounded-full p-0.5 hover:bg-destructive/20 text-muted-foreground hover:text-destructive"><X size={14} /></button>
          </div>
        ))}
        <Button variant="ghost" size="sm" onClick={() => { if (isCreateMode) { setActiveCreationTabId(null); } else { setActiveEditingTabId(null); } }} className="ml-2 mb-1 shrink-0">+</Button>
      </div>
    );
  };

  const CanvasControls = () => (
    <>
      <Separator className="my-4" />
      <div className="flex flex-col gap-2 px-3">
        <div className="text-sm font-bold mb-1">Canvas</div>
        <div className="flex items-center justify-between">
          <Tooltip><TooltipTrigger asChild><Button variant="secondary" size="icon" onClick={handleUndo} disabled={isCreateMode || !activeData || activeData.past.length === 0}><Undo2 size={16} /></Button></TooltipTrigger><TooltipContent side="right"><p>Undo</p></TooltipContent></Tooltip>
          <Tooltip><TooltipTrigger asChild><Button variant="secondary" size="icon" onClick={handleRedo} disabled={isCreateMode || !activeData || activeData.future.length === 0}><Redo2 size={16} /></Button></TooltipTrigger><TooltipContent side="right"><p>Redo</p></TooltipContent></Tooltip>
        </div>
        <div className="flex items-center justify-between mt-2">
          <Tooltip><TooltipTrigger asChild><Button variant="secondary" size="icon" onClick={() => setZoom(z => Math.max(0.1, z / 1.2))}><ZoomOut size={16} /></Button></TooltipTrigger><TooltipContent side="right"><p>Zoom Out</p></TooltipContent></Tooltip>
          <Tooltip><TooltipTrigger asChild><Button variant="ghost" className="flex-1" onClick={() => setZoom(1)}>{(zoom * 100).toFixed(0)}%</Button></TooltipTrigger><TooltipContent side="right"><p>Reset Zoom</p></TooltipContent></Tooltip>
          <Tooltip><TooltipTrigger asChild><Button variant="secondary" size="icon" onClick={() => setZoom(z => Math.min(5, z * 1.2))}><ZoomIn size={16} /></Button></TooltipTrigger><TooltipContent side="right"><p>Zoom In</p></TooltipContent></Tooltip>
        </div>
      </div>
    </>
  );

  return (
    <TooltipProvider delayDuration={100}>
      <div className="flex flex-col h-screen w-screen bg-background text-foreground overflow-hidden">
        <header className="h-14 flex items-center justify-between px-4 border-b shrink-0">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold">PGR2</h1>
            <Tooltip><TooltipTrigger asChild><HelpCircle className="h-5 w-5 text-muted-foreground" /></TooltipTrigger><TooltipContent><p>Help</p></TooltipContent></Tooltip>
          </div>
          <div className="flex items-center gap-4">
            <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon"><Headset className="h-5 w-5" /></Button></TooltipTrigger><TooltipContent><p>Support</p></TooltipContent></Tooltip>
            <Button variant="outline" className="flex items-center gap-2 rounded-full h-8 px-3">
              <Coins className="h-4 w-4 text-yellow-400" />
              <span className="font-semibold text-sm">1,250</span>
            </Button>
            {/* --- CORRECTED USER DISPLAY --- */}
            {user ? (
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium hidden sm:inline-block">{user.username}</span>
                <Button variant="outline" size="sm" onClick={logout}>
                  Logout
                </Button>
              </div>
            ) : null}
          </div>
        </header>
        <PanelGroup direction="horizontal" className="flex-1">
          <Panel defaultSize={12} minSize={10} maxSize={15} className="p-2 sm:p-4 bg-muted/40 border-r flex flex-col justify-between">
            <div>
              <div className="flex flex-col gap-2"><div className="text-sm font-bold mb-2 px-3">Tools</div>{tools.map(tool => (<Button key={tool.id} variant={activeTool === tool.id ? 'default' : 'secondary'} size="lg" className="w-full justify-start text-base h-12" onClick={() => setActiveTool(tool.id)}><tool.icon className="h-5 w-5 mr-3" />{tool.label}</Button>))}</div>
              {!isCreateMode && <CanvasControls />}
            </div>
            <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}><Sun className="h-[1.2rem] w-[1.2rem] rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" /><Moon className="absolute h-[1.2rem] w-[1.2rem] rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" /></Button></TooltipTrigger><TooltipContent side="right"><p>Toggle Theme</p></TooltipContent></Tooltip>
          </Panel>
          <PanelResizeHandle className="w-1.5 bg-muted/50 hover:bg-muted transition-colors" />
          <Panel>
            <PanelGroup direction="horizontal">
              <Panel>
                <div className="h-full w-full flex flex-col bg-background">
                  <TabBar />
                  <div ref={canvasRef} onMouseDown={handleMouseDown} onMouseMove={handleMouseMove} onMouseUp={handleMouseUpOrLeave} onMouseLeave={handleMouseUpOrLeave} className={cn("flex-1 p-4 bg-muted/20 overflow-hidden flex items-center justify-center relative", {'cursor-grab': zoom > 1 && !isPanning, 'cursor-grabbing': isPanning})}>{renderCanvasContent()}</div>
                </div>
              </Panel>
              <PanelResizeHandle className="w-1.5 bg-muted/50 hover:bg-muted transition-colors" />
              <Panel defaultSize={20} minSize={15} maxSize={35}>
                <div className="h-full bg-muted/40 border-l flex flex-col">
                  <div className="p-4 shrink-0 border-b"><h2 className="font-bold text-lg">{activeToolData?.label}</h2><p className="text-sm text-muted-foreground">Adjust parameters for the active tool.</p></div>
                  <div className="flex-1 overflow-y-auto px-4 py-4">
                    <ToolOptionsPanel
                      activeTool={activeTool}
                      prompt={prompt}
                      setPrompt={handlePromptChange}
                      quality={quality}
                      setQuality={handleQualityChange}
                      params={activeData?.params || initialParams}
                      setParams={handleParamsChange}
                    />
                  </div>
                  <div className="p-4 flex flex-col gap-3 border-t mt-auto shrink-0">
                    <Button size="lg" className="w-full font-bold" onClick={handleApply} disabled={isActionButtonDisabled}>
                      {isGenerating ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />WORKING...</> : isCreateMode ? 'CREATE' : 'APPLY'}
                    </Button>
                    {activeData && activeData.currentImageSrc.length > 0 && (
                      <Button size="lg" className="w-full" variant="outline" onClick={handleDownload}>Download</Button>
                    )}
                  </div>
                </div>
              </Panel>
            </PanelGroup>
          </Panel>
        </PanelGroup>
      </div>
      <AlertDialog open={tabToClose !== null} onOpenChange={() => setTabToClose(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Are you sure?</AlertDialogTitle><AlertDialogDescription>Any unsaved changes will be lost. This action cannot be undone.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={confirmCloseTab}>Continue</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    </TooltipProvider>
  );
}