import React, { useState, useRef, useEffect } from 'react';
import { Download, Settings, Wand2 } from 'lucide-react';

const PowerPaintEditor = ({ initialImage, onReset }) => {
    const [isLoading, setIsLoading] = useState(false);
    const [mode, setMode] = useState('brush');
    const [brushSize, setBrushSize] = useState(20);
    const [isDrawing, setIsDrawing] = useState(false);
    const [history, setHistory] = useState([]);
    const [prompt, setPrompt] = useState('');
    const [samPoints, setSamPoints] = useState([]);
    const [showSettings, setShowSettings] = useState(false);

    // Updated settings for new models
    const [modelType, setModelType] = useState('sdxl');
    const [steps, setSteps] = useState(30);
    const [strength, setStrength] = useState(0.99);
    const [guidanceScale, setGuidanceScale] = useState(8.5);
    const [seed, setSeed] = useState(42);
    const [negativePrompt, setNegativePrompt] = useState('');

    const containerRef = useRef(null);
    const canvasRef = useRef(null);
    const maskCanvasRef = useRef(null);
    const contextRef = useRef(null);
    const maskContextRef = useRef(null);

    useEffect(() => {
        if (!initialImage || !containerRef.current) return;

        const img = new Image();
        img.onload = () => {
            const container = containerRef.current;
            const canvas = canvasRef.current;
            const maskCanvas = maskCanvasRef.current;

            if (!container || !canvas || !maskCanvas) return;

            const containerWidth = window.innerWidth;
            const containerHeight = window.innerHeight - 140;

            const scale = Math.min(
                containerWidth / img.width,
                containerHeight / img.height
            ) * 0.9;

            const scaledWidth = img.width * scale;
            const scaledHeight = img.height * scale;

            [canvas, maskCanvas].forEach(c => {
                c.style.width = `${scaledWidth}px`;
                c.style.height = `${scaledHeight}px`;
                c.width = img.width;
                c.height = img.height;

                const ctx = c.getContext('2d');
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
            });

            const context = canvas.getContext('2d');
            context.drawImage(img, 0, 0, img.width, img.height);

            contextRef.current = context;
            maskContextRef.current = maskCanvas.getContext('2d');

            setHistory([{
                id: 'original',
                processedImage: initialImage,
                isOriginal: true
            }]);
        };
        img.src = initialImage;
    }, [initialImage]);

    const startDrawing = ({ nativeEvent }) => {
        if (mode !== 'brush') return;

        const canvas = maskCanvasRef.current;
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const x = (nativeEvent.clientX - rect.left) * scaleX;
        const y = (nativeEvent.clientY - rect.top) * scaleY;

        maskContextRef.current.beginPath();
        maskContextRef.current.moveTo(x, y);
        maskContextRef.current.lineWidth = brushSize * 2;
        maskContextRef.current.strokeStyle = '#ffffff';
        setIsDrawing(true);
    };

    const draw = ({ nativeEvent }) => {
        if (!isDrawing || mode !== 'brush') return;

        const canvas = maskCanvasRef.current;
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const x = (nativeEvent.clientX - rect.left) * scaleX;
        const y = (nativeEvent.clientY - rect.top) * scaleY;

        maskContextRef.current.lineTo(x, y);
        maskContextRef.current.stroke();
    };

    const stopDrawing = () => {
        if (!isDrawing) return;
        maskContextRef.current.closePath();
        setIsDrawing(false);
    };

    const handleCanvasClick = ({ nativeEvent }) => {
        if (mode !== 'sam') return;

        const canvas = maskCanvasRef.current;
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const x = (nativeEvent.clientX - rect.left) * scaleX / canvas.width;
        const y = (nativeEvent.clientY - rect.top) * scaleY / canvas.height;

        setSamPoints(prev => [...prev, { x, y }]);

        const ctx = maskContextRef.current;
        ctx.fillStyle = 'red';
        ctx.beginPath();
        ctx.arc(x * canvas.width, y * canvas.height, 5, 0, 2 * Math.PI);
        ctx.fill();
    };

    const generateSamMask = async () => {
        if (samPoints.length === 0) return;

        try {
            setIsLoading(true);
            const imageDataUrl = canvasRef.current.toDataURL('image/png');

            const response = await fetch('http://localhost:8000/api/sam', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    points: samPoints,
                    image: imageDataUrl
                })
            });

            if (!response.ok) throw new Error('SAM API call failed');

            const data = await response.json();

            const img = new Image();
            img.onload = () => {
                maskContextRef.current.clearRect(0, 0, maskCanvasRef.current.width, maskCanvasRef.current.height);
                maskContextRef.current.drawImage(img, 0, 0, maskCanvasRef.current.width, maskCanvasRef.current.height);
            };
            img.src = `data:image/png;base64,${data.mask}`;

            setSamPoints([]);
        } catch (error) {
            console.error('Error generating SAM mask:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const handleInpaint = async () => {
        if (!prompt) return;

        try {
            setIsLoading(true);
            const imageDataUrl = canvasRef.current.toDataURL('image/png');
            const maskDataUrl = maskCanvasRef.current.toDataURL('image/png');

            const response = await fetch('http://localhost:8000/api/inpaint', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    model_type: modelType,
                    prompt,
                    negative_prompt: negativePrompt,
                    steps,
                    guidance_scale: guidanceScale,
                    strength,
                    seed,
                    image: imageDataUrl,
                    mask: maskDataUrl
                })
            });

            if (!response.ok) throw new Error('Inpainting failed');

            const data = await response.json();

            const img = new Image();
            img.onload = () => {
                contextRef.current.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
                contextRef.current.drawImage(img, 0, 0, canvasRef.current.width, canvasRef.current.height);

                setHistory(prev => [...prev, {
                    id: Date.now(),
                    processedImage: `data:image/png;base64,${data.processed_image}`,
                    isOriginal: false
                }]);

                maskContextRef.current.clearRect(0, 0, maskCanvasRef.current.width, maskCanvasRef.current.height);
            };
            img.src = `data:image/png;base64,${data.processed_image}`;

        } catch (error) {
            console.error('Error during inpainting:', error);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-white" ref={containerRef}>
            <div className="text-center py-4">
                <h1 className="text-2xl font-semibold">PowerPaint Editor</h1>
            </div>

            <div className="flex flex-col items-center justify-center h-[calc(100vh-140px)]">
                <div className="relative">
                    {isLoading && (
                        <div className="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center z-10">
                            <div className="text-white">Processing...</div>
                        </div>
                    )}
                    <canvas 
                        ref={canvasRef} 
                        className="editor-canvas"
                    />
                    <canvas
                        ref={maskCanvasRef}
                        className="absolute top-0 left-0 editor-canvas"
                        onMouseDown={mode === 'brush' ? startDrawing : handleCanvasClick}
                        onMouseMove={draw}
                        onMouseUp={stopDrawing}
                        onMouseLeave={stopDrawing}
                        style={{ cursor: mode === 'brush' ? 'crosshair' : 'pointer' }}
                    />
                </div>

                <div className="absolute top-4 left-4">
                    <div className="flex gap-2">
                        {history.map((item) => (
                            <div
                                key={item.id}
                                className="relative cursor-pointer group"
                                onClick={() => {
                                    const img = new Image();
                                    img.onload = () => {
                                        contextRef.current.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
                                        contextRef.current.drawImage(img, 0, 0, canvasRef.current.width, canvasRef.current.height);
                                    };
                                    img.src = item.processedImage;
                                }}
                            >
                                <img
                                    src={item.processedImage}
                                    alt={item.isOriginal ? "Original" : "History"}
                                    className="w-20 h-16 object-cover rounded border border-gray-200"
                                />
                                {item.isOriginal && (
                                    <div className="absolute bottom-0 left-0 right-0 bg-black bg-opacity-50 text-white text-xs text-center py-1">
                                        Original
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            <div className="fixed bottom-0 left-0 right-0 h-20 flex items-center justify-center gap-4 bg-white border-t border-gray-100">
                <div className="flex items-center gap-4">
                    <button
                        onClick={() => setMode(mode === 'brush' ? 'sam' : 'brush')}
                        className={`flex items-center gap-2 px-4 py-2 rounded ${mode === 'sam' ? 'bg-[#abf134] text-black' : 'bg-white border border-gray-200'}`}
                    >
                        <Wand2 className="w-4 h-4" />
                        {mode === 'sam' ? 'SAM Mode' : 'Brush Mode'}
                    </button>

                    {mode === 'sam' && samPoints.length > 0 && (
                        <button
                            onClick={generateSamMask}
                            className="flex items-center gap-2 px-4 py-2 bg-[#abf134] text-black rounded hover:bg-[#9ed830]"
                        >
                            Generate Mask
                        </button>
                    )}

                    <div className={`flex items-center gap-2 ${mode === 'sam' ? 'opacity-50' : ''}`}>
                        <span className="text-sm">Brush Size</span>
                        <input
                            type="range"
                            min="1"
                            max="50"
                            value={brushSize}
                            onChange={(e) => setBrushSize(parseInt(e.target.value))}
                            className="w-32"
                            disabled={mode === 'sam'}
                        />
                    </div>

                    <select
                        value={modelType}
                        onChange={(e) => setModelType(e.target.value)}
                        className="px-4 py-2 border border-gray-200 rounded"
                    >
                        <option value="sdxl">SDXL (Best Quality)</option>
                        <option value="realistic_vision">Realistic Vision (Photorealistic)</option>
                        <option value="deliberate">Deliberate (Detailed)</option>
                    </select>

                    <button
                        onClick={() => setShowSettings(!showSettings)}
                        className="p-2 hover:bg-gray-100 rounded"
                    >
                        <Settings className="w-5 h-5" />
                    </button>

                    {showSettings && (
                        <div className="absolute bottom-24 right-4 bg-white p-4 rounded-lg shadow-lg border border-gray-200 w-80">
                            <h3 className="font-medium mb-4">Advanced Settings</h3>
                            <div className="space-y-4">
                                <div>
                                    <label className="text-sm font-medium">Steps: {steps}</label>
                                    <input
                                        type="range"
                                        min="1"
                                        max="100"
                                        value={steps}
                                        onChange={(e) => setSteps(parseInt(e.target.value))}
                                        className="w-full"
                                    />
                                </div>
                                <div>
                                    <label className="text-sm font-medium">Strength: {strength}</label>
                                    <input
                                        type="range"
                                        min="0"
                                        max="1"
                                        step="0.01"
                                        value={strength}
                                        onChange={(e) => setStrength(parseFloat(e.target.value))}
                                        className="w-full"
                                    />
                                </div>
                                <div>
                                    <label className="text-sm font-medium">Guidance Scale: {guidanceScale}</label>
                                    <input
                                        type="range"
                                        min="1"
                                        max="20"
                                        step="0.5"
                                        value={guidanceScale}
                                        onChange={(e) => setGuidanceScale(parseFloat(e.target.value))}
                                        className="w-full"
                                    />
                                </div>
                                <div>
                                    <label className="text-sm font-medium">Seed</label>
                                    <input
                                        type="number"
                                        value={seed}
                                        onChange={(e) => setSeed(parseInt(e.target.value))}
                                        className="w-full p-2 border rounded"
                                    />
                                </div>
                                <div>
                                    <label className="text-sm font-medium">Negative Prompt</label>
                                    <textarea
                                        value={negativePrompt}
                                        onChange={(e) => setNegativePrompt(e.target.value)}
                                        className="w-full p-2 border rounded"
                                        rows={3}
                                        placeholder="Enter negative prompt..."
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    <input
                        type="text"
                        placeholder="Enter prompt..."
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        className="px-4 py-2 border border-gray-200 rounded w-64"
                    />

                    <button
                        onClick={handleInpaint}
                        disabled={!prompt || isLoading}
                        className={`flex items-center gap-2 px-4 py-2 rounded ${prompt ? 'bg-[#abf134] text-black hover:bg-[#9ed830]' : 'bg-gray-100 text-gray-400 cursor-not-allowed'}`}
                    >
                        {isLoading ? 'Processing...' : 'Generate'}
                    </button>

                    <button
                        onClick={() => {
                            const currentCanvasState = canvasRef.current.toDataURL('image/png');
                            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
                            const link = document.createElement('a');
                            link.download = `powerpaint-${timestamp}.png`;
                            link.href = currentCanvasState;
                            link.click();
                        }}
                        className="flex items-center gap-2 px-4 py-2 bg-[#abf134] text-black rounded hover:bg-[#9ed830]"
                    >
                        <Download className="w-4 h-4" />
                        Download
                    </button>
                </div>
            </div>
        </div>
    );
};

export default PowerPaintEditor;