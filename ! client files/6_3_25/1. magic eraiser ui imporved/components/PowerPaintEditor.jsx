import React, { useState, useRef, useEffect } from 'react';
import { Download, Settings, Wand2, Undo, Redo, Eye, ChevronLeft, ChevronRight, X, Plus, Minus, Menu, Lock, Unlock, MessageSquare, ZoomIn } from 'lucide-react';

const MAX_ZOOM_LEVEL = 5;
const HISTORY_TABS_PER_PAGE = 4;

const PowerPaintEditor = ({ initialImage, onReset }) => {
    // Core state
    const [isLoading, setIsLoading] = useState(false);
    const [mode, setMode] = useState('brush');
    const [brushSize, setBrushSize] = useState(20);
    const [isDrawing, setIsDrawing] = useState(false);
    const [history, setHistory] = useState([]);
    const [historyIndex, setHistoryIndex] = useState(0);
    const [currentHistoryItem, setCurrentHistoryItem] = useState(null);
    const [prompt, setPrompt] = useState('');
    const [samPoints, setSamPoints] = useState([]);
    const [showSettings, setShowSettings] = useState(false);

    // Enhanced UI state
    const [showHistory, setShowHistory] = useState(false);
    const [historyMinimized, setHistoryMinimized] = useState(true);
    const [showInstructions, setShowInstructions] = useState(false);
    const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
    const [tabToDelete, setTabToDelete] = useState(null);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [isMobile, setIsMobile] = useState(false);
    const [isCanvasLocked, setIsCanvasLocked] = useState(false);
    const [showFeedbackDialog, setShowFeedbackDialog] = useState(false);
    const [historyPageIndex, setHistoryPageIndex] = useState(0);
    const [lastNonOriginalItem, setLastNonOriginalItem] = useState(null);
    const [showBrushSizeIndicator, setShowBrushSizeIndicator] = useState(false);

    // Zoom state
    const [zoomLevel, setZoomLevel] = useState(0); // 0 = 100%, 1 = 110%, etc.
    const [isZoomed, setIsZoomed] = useState(false);
    const [isPanning, setIsPanning] = useState(false);
    const [panPosition, setPanPosition] = useState({ x: 0, y: 0 });
    const [lastPanPos, setLastPanPos] = useState({ x: 0, y: 0 });
    const [showZoomControls, setShowZoomControls] = useState(false);
    const [zoomDrawMode, setZoomDrawMode] = useState(false); // Drawing mode while zoomed

    // Original model settings
    const [modelType, setModelType] = useState('sdxl');
    const [steps, setSteps] = useState(30);
    const [strength, setStrength] = useState(0.99);
    const [guidanceScale, setGuidanceScale] = useState(8.5);
    const [seed, setSeed] = useState(42);
    const [negativePrompt, setNegativePrompt] = useState('');

    // Refs
    const containerRef = useRef(null);
    const canvasRef = useRef(null);
    const maskCanvasRef = useRef(null);
    const contextRef = useRef(null);
    const maskContextRef = useRef(null);
    const maskBackupRef = useRef(null); // For storing mask state during processing
    const brushIndicatorTimeoutRef = useRef(null);
    const hasDrawnRef = useRef(false);
    const historyContainerRef = useRef(null);
    const canvasContainerRef = useRef(null);
    const lastPoint = useRef({ x: 0, y: 0 });

    // Check if device is mobile
    useEffect(() => {
        const checkMobile = () => {
            setIsMobile(window.innerWidth < 768);
            setShowHistory(false);
        };
        
        checkMobile();
        window.addEventListener('resize', checkMobile);
        
        return () => {
            window.removeEventListener('resize', checkMobile);
        };
    }, []);

    // Reset pan position when zoom level changes to 0
    useEffect(() => {
        if (zoomLevel === 0) {
            setPanPosition({ x: 0, y: 0 });
            setIsZoomed(false);
            setZoomDrawMode(false);
        } else {
            setIsZoomed(true);
        }
    }, [zoomLevel]);

    // Initialize canvas when image loads
    useEffect(() => {
        if (!initialImage || !containerRef.current) return;

        const img = new Image();
        img.onload = () => {
            const container = containerRef.current;
            const canvas = canvasRef.current;
            const maskCanvas = maskCanvasRef.current;

            if (!container || !canvas || !maskCanvas) return;

            const containerWidth = window.innerWidth;
            const containerHeight = window.innerHeight - (isMobile ? 140 : 80);

            const scale = Math.min(
                containerWidth / img.width,
                containerHeight / img.height
            ) * (isMobile ? 0.85 : 0.9);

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
            
            // Make sure mask canvas starts completely transparent
            maskContextRef.current.clearRect(0, 0, maskCanvas.width, maskCanvas.height);

            // Initialize history with original image
            const initialHistoryItem = {
                id: 'original',
                processedImage: initialImage,
                isOriginal: true
            };
            setHistory([initialHistoryItem]);
            setCurrentHistoryItem(initialHistoryItem);
            setHistoryIndex(0);
        };
        img.src = initialImage;
    }, [initialImage, isMobile]);

    // Handle window resize
    useEffect(() => {
        const handleResize = () => {
            if (!initialImage || !containerRef.current || !canvasRef.current) return;
            
            const img = new Image();
            img.onload = () => {
                const container = containerRef.current;
                const canvas = canvasRef.current;
                const maskCanvas = maskCanvasRef.current;

                if (!container || !canvas || !maskCanvas) return;

                const containerWidth = window.innerWidth;
                const containerHeight = window.innerHeight - (isMobile ? 140 : 80);

                const scale = Math.min(
                    containerWidth / img.width,
                    containerHeight / img.height
                ) * (isMobile ? 0.85 : 0.9);

                const scaledWidth = img.width * scale;
                const scaledHeight = img.height * scale;

                [canvas, maskCanvas].forEach(c => {
                    c.style.width = `${scaledWidth}px`;
                    c.style.height = `${scaledHeight}px`;
                });
                
                // Reset zoom when resizing window
                setZoomLevel(0);
                setPanPosition({ x: 0, y: 0 });
            };
            img.src = initialImage;
        };

        window.addEventListener('resize', handleResize);
        return () => {
            window.removeEventListener('resize', handleResize);
        };
    }, [initialImage, isMobile]);

    // Update history page index when adding new items
    useEffect(() => {
        if (history.length > 0) {
            const nonOriginalItems = history.filter(item => !item.isOriginal);
            const currentItemIndex = nonOriginalItems.findIndex(item => 
                currentHistoryItem && item.id === currentHistoryItem.id);
            
            if (currentItemIndex >= 0) {
                setHistoryPageIndex(Math.floor(currentItemIndex / HISTORY_TABS_PER_PAGE));
            }
        }
    }, [history, currentHistoryItem]);

    // Add keyboard shortcut support
    useEffect(() => {
        const handleKeyDown = (e) => {
            // Skip shortcuts on mobile or if user is typing in an input field
            if (isMobile || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || showDeleteConfirmation) {
                // Allow only Enter/Escape in confirmation dialog
                if (showDeleteConfirmation) {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        handleConfirmDelete();
                    } else if (e.key === 'Escape') {
                        e.preventDefault();
                        setShowDeleteConfirmation(false);
                        setTabToDelete(null);
                    }
                }
                return;
            }
            
            // Undo/Redo
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
                e.preventDefault();
                handleUndo();
            }
            if ((e.ctrlKey || e.metaKey) && ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y')) {
                e.preventDefault();
                handleRedo();
            }
            
            // Toggle features
            if (e.key === 'h') {
                e.preventDefault();
                if (!showHistory) {
                    setShowHistory(true);
                    setHistoryMinimized(false);
                } else {
                    setShowHistory(false);
                }
            }
            if (e.key.toLowerCase() === 'l') {
                e.preventDefault();
                toggleCanvasLock();
            }
            
            // Brush size
            if ((e.key === '+' || e.key === '=') && e.shiftKey) {
                e.preventDefault();
                increaseBrushSize();
            }
            if ((e.key === '-' || e.key === '_') && e.shiftKey) {
                e.preventDefault();
                decreaseBrushSize();
            }
            
            // Zoom controls
            if (e.key.toLowerCase() === 'z') {
                e.preventDefault();
                
                if (isZoomed && !e.shiftKey) {
                    setZoomDrawMode(prev => !prev);
                } else {
                    setShowZoomControls(prev => !prev);
                    if (!showZoomControls && zoomLevel === 0) {
                        handleZoomIn();
                    }
                }
            }
            
            // Toggle between brush and SAM mode
            if (e.key.toLowerCase() === 'm') {
                e.preventDefault();
                setMode(mode === 'brush' ? 'sam' : 'brush');
            }
            
            // Toggle original view
            if (e.key.toLowerCase() === 'o' && !isLoading) {
                e.preventDefault();
                toggleOriginalView();
            }
            
            // Show instructions
            if (e.key.toLowerCase() === 'i' && !isLoading) {
                e.preventDefault();
                setShowInstructions(prev => !prev);
            }
            
            // Download
            if (e.key.toLowerCase() === 'd' && !isLoading) {
                e.preventDefault();
                handleDownload();
            }
            
            // Toggle settings
            if (e.key.toLowerCase() === 's' && !isLoading && !e.ctrlKey && !e.metaKey) {
                e.preventDefault();
                setShowSettings(prev => !prev);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [
        history, historyIndex, brushSize, mode, isLoading, 
        currentHistoryItem, showDeleteConfirmation, tabToDelete, 
        isMobile, showHistory, zoomLevel, showZoomControls, isZoomed
    ]);

    // Add mouse wheel support for brush size or zoom
    useEffect(() => {
        const handleWheel = (e) => {
            if (e.shiftKey) {
                e.preventDefault();
                
                if (isZoomed) {
                    if (e.deltaY < 0) {
                        handleZoomIn();
                    } else {
                        handleZoomOut();
                    }
                } else {
                    if (e.deltaY < 0) {
                        increaseBrushSize();
                    } else {
                        decreaseBrushSize();
                    }
                }
            }
        };

        const canvas = maskCanvasRef.current;
        if (canvas) {
            canvas.addEventListener('wheel', handleWheel, { passive: false });
        }

        return () => {
            if (canvas) {
                canvas.removeEventListener('wheel', handleWheel);
            }
        };
    }, [brushSize, isZoomed, zoomLevel]);

    // Canvas coordinates utility function
    const getCanvasCoordinates = (clientX, clientY) => {
        const canvas = maskCanvasRef.current;
        if (!canvas) return { x: 0, y: 0 };
        
        const rect = canvas.getBoundingClientRect();
        
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        
        const displayX = clientX - rect.left;
        const displayY = clientY - rect.top;
        
        const x = displayX * scaleX;
        const y = displayY * scaleY;
        
        return { x, y };
    };

    // Drawing helper functions
    const drawPoint = (ctx, x, y, size) => {
        if (!ctx) return;
        
        ctx.fillStyle = 'rgba(255, 0, 0, 0.3)';
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fill();
    };

    const drawLine = (ctx, x1, y1, x2, y2, size) => {
        if (!ctx) return;
        
        // Special technique to prevent overlay buildup
        ctx.globalCompositeOperation = 'destination-out';
        
        const dist = Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
        const steps = Math.max(Math.floor(dist / 5), 1);
        
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const x = x1 + (x2 - x1) * t;
            const y = y1 + (y2 - y1) * t;
            
            ctx.beginPath();
            ctx.arc(x, y, size, 0, Math.PI * 2);
            ctx.fill();
        }
        
        ctx.globalCompositeOperation = 'source-over';
        
        ctx.fillStyle = 'rgba(255, 0, 0, 0.3)';
        
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const x = x1 + (x2 - x1) * t;
            const y = y1 + (y2 - y1) * t;
            
            ctx.beginPath();
            ctx.arc(x, y, size, 0, Math.PI * 2);
            ctx.fill();
        }
    };

    // Brush size indicator
    const showBrushSizePreview = (size) => {
        setShowBrushSizeIndicator(true);
        
        if (brushIndicatorTimeoutRef.current) {
            clearTimeout(brushIndicatorTimeoutRef.current);
        }
        
        brushIndicatorTimeoutRef.current = setTimeout(() => {
            setShowBrushSizeIndicator(false);
        }, 500);
    };

    const increaseBrushSize = () => {
        setBrushSize(prev => {
            const newSize = Math.min(prev + 5, 50);
            showBrushSizePreview(newSize);
            return newSize;
        });
    };

    const decreaseBrushSize = () => {
        setBrushSize(prev => {
            const newSize = Math.max(prev - 5, 1);
            showBrushSizePreview(newSize);
            return newSize;
        });
    };

    const handleBrushSizeChange = (e) => {
        const newSize = parseInt(e.target.value);
        setBrushSize(newSize);
        showBrushSizePreview(newSize);
    };

    // Zoom functions
    const getZoomPercentage = (level) => {
        return 100 + (level * 10);
    };

    const handleZoomIn = () => {
        setZoomLevel(prev => {
            const newLevel = Math.min(prev + 1, MAX_ZOOM_LEVEL);
            if (newLevel > 0 && prev === 0) {
                setShowZoomControls(true);
            }
            return newLevel;
        });
    };
    
    const handleZoomOut = () => {
        setZoomLevel(prev => {
            const newLevel = Math.max(prev - 1, 0);
            if (newLevel === 0) {
                setPanPosition({ x: 0, y: 0 });
            }
            return newLevel;
        });
    };
    
    const handleResetZoom = () => {
        setZoomLevel(0);
        setPanPosition({ x: 0, y: 0 });
    };

    // Canvas lock toggle
    const toggleCanvasLock = () => {
        setIsCanvasLocked(prev => !prev);
    };

    // Drawing event handlers
    const startDrawing = (event) => {
        if (isCanvasLocked) return;
        if (isZoomed && !zoomDrawMode) return;
        
        if (isDrawing) return;
        
        let nativeEvent;
        
        if (event.type === 'touchstart') {
            nativeEvent = event.touches[0];
            event.preventDefault();
        } else {
            nativeEvent = event;
            if (nativeEvent.button !== 0) return;
        }
        
        if (mode === 'original') return;
        if (mode === 'sam') {
            handleCanvasClick(nativeEvent);
            return;
        }
        
        if (!maskContextRef.current) return;
        
        const { x, y } = getCanvasCoordinates(nativeEvent.clientX, nativeEvent.clientY);
        lastPoint.current = { x, y };
        
        drawPoint(maskContextRef.current, x, y, brushSize);
        hasDrawnRef.current = true;
        
        setIsDrawing(true);
    };

    const draw = (event) => {
        if (isCanvasLocked) return;
        if (isZoomed && !zoomDrawMode) return;
        if (!isDrawing || !maskContextRef.current) return;
        if (mode !== 'brush') return;
        
        let nativeEvent;
        
        if (event.type === 'touchmove') {
            nativeEvent = event.touches[0];
            event.preventDefault();
        } else {
            nativeEvent = event;
        }
        
        const { x, y } = getCanvasCoordinates(nativeEvent.clientX, nativeEvent.clientY);
        
        drawLine(maskContextRef.current, lastPoint.current.x, lastPoint.current.y, x, y, brushSize);
        hasDrawnRef.current = true;
        
        lastPoint.current = { x, y };
    };

    // Handle SAM point selection
    const handleCanvasClick = (nativeEvent) => {
        if (mode !== 'sam') return;
        if (isCanvasLocked) return;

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

    const stopDrawing = async (event) => {
        if (isCanvasLocked) return;
        if (isZoomed && !zoomDrawMode) return;
        
        if (isDrawing) {
            setIsDrawing(false);
        } else {
            return;
        }
        
        if (mode === 'original' || !maskContextRef.current) return;
        if (!hasDrawnRef.current) return;
        
        const maskData = maskContextRef.current.getImageData(
            0, 0, 
            maskCanvasRef.current.width, 
            maskCanvasRef.current.height
        );
        
        let hasContent = false;
        for (let i = 0; i < maskData.data.length; i += 4) {
            if (maskData.data[i] > 0) {
                hasContent = true;
                break;
            }
        }
        
        if (!hasContent) return;

        hasDrawnRef.current = false;

        try {
            // Back up the mask canvas state before processing
            maskBackupRef.current = maskContextRef.current.getImageData(
                0, 0, 
                maskCanvasRef.current.width, 
                maskCanvasRef.current.height
            );
            
            setIsLoading(true);

            // Convert canvas to dataURL for API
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

                const newHistoryItem = {
                    id: Date.now(),
                    processedImage: `data:image/png;base64,${data.processed_image}`,
                    isOriginal: false
                };
                
                if (historyIndex < history.length - 1) {
                    setHistory(prev => prev.slice(0, historyIndex + 1));
                }
                
                setHistory(prev => [...prev, newHistoryItem]);
                setHistoryIndex(prev => prev + 1);
                setCurrentHistoryItem(newHistoryItem);
                setLastNonOriginalItem(newHistoryItem);

                const nonOriginalItems = [...history, newHistoryItem].filter(item => !item.isOriginal);
                const newItemIndex = nonOriginalItems.length - 1;
                setHistoryPageIndex(Math.floor(newItemIndex / HISTORY_TABS_PER_PAGE));

                maskContextRef.current.clearRect(0, 0, maskCanvasRef.current.width, maskCanvasRef.current.height);
                maskBackupRef.current = null;
            };
            img.src = `data:image/png;base64,${data.processed_image}`;

        } catch (error) {
            console.error('Error during inpainting:', error);
            if (maskBackupRef.current) {
                maskContextRef.current.putImageData(maskBackupRef.current, 0, 0);
            }
        } finally {
            setIsLoading(false);
        }
    };

    // Generate SAM mask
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

    // Handle inpainting with current mask and options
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

                const newHistoryItem = {
                    id: Date.now(),
                    processedImage: `data:image/png;base64,${data.processed_image}`,
                    isOriginal: false
                };

                if (historyIndex < history.length - 1) {
                    setHistory(prev => prev.slice(0, historyIndex + 1));
                }
                
                setHistory(prev => [...prev, newHistoryItem]);
                setHistoryIndex(prev => prev + 1);
                setCurrentHistoryItem(newHistoryItem);
                setLastNonOriginalItem(newHistoryItem);

                const nonOriginalItems = [...history, newHistoryItem].filter(item => !item.isOriginal);
                const newItemIndex = nonOriginalItems.length - 1;
                setHistoryPageIndex(Math.floor(newItemIndex / HISTORY_TABS_PER_PAGE));

                maskContextRef.current.clearRect(0, 0, maskCanvasRef.current.width, maskCanvasRef.current.height);
            };
            img.src = `data:image/png;base64,${data.processed_image}`;

        } catch (error) {
            console.error('Error during inpainting:', error);
        } finally {
            setIsLoading(false);
        }
    };

    // Pan handlers
    const startPanning = (event) => {
        if (!isZoomed || zoomDrawMode || isDrawing) return;
        
        let nativeEvent;
        if (event.type === 'touchstart') {
            nativeEvent = event.touches[0];
            event.preventDefault();
        } else {
            nativeEvent = event;
            if (nativeEvent.button !== 0) return;
        }
        
        setIsPanning(true);
        setLastPanPos({
            x: nativeEvent.clientX,
            y: nativeEvent.clientY
        });
    };
    
    const handlePanning = (event) => {
        if (!isPanning || !isZoomed) return;
        
        let nativeEvent;
        if (event.type === 'touchmove') {
            nativeEvent = event.touches[0];
            event.preventDefault();
        } else {
            nativeEvent = event;
        }
        
        const deltaX = nativeEvent.clientX - lastPanPos.x;
        const deltaY = nativeEvent.clientY - lastPanPos.y;
        
        setLastPanPos({
            x: nativeEvent.clientX,
            y: nativeEvent.clientY
        });
        
        const canvas = canvasRef.current;
        if (!canvas) return;
        
        const rect = canvas.getBoundingClientRect();
        const zoomFactor = 1 + (zoomLevel * 0.1);
        
        const maxPanX = (rect.width * (zoomFactor - 1)) / (2 * zoomFactor);
        const maxPanY = (rect.height * (zoomFactor - 1)) / (2 * zoomFactor);
        
        setPanPosition(prev => {
            const newX = Math.max(-maxPanX, Math.min(maxPanX, prev.x - deltaX / zoomFactor));
            const newY = Math.max(-maxPanY, Math.min(maxPanY, prev.y - deltaY / zoomFactor));
            return { x: newX, y: newY };
        });
    };
    
    const stopPanning = () => {
        setIsPanning(false);
    };

    // History navigation
    const loadImageToCanvas = (imageSrc, index) => {
        const img = new Image();
        img.onload = () => {
            contextRef.current.clearRect(
                0, 0,
                canvasRef.current.width,
                canvasRef.current.height
            );
            contextRef.current.drawImage(img, 0, 0);
            maskContextRef.current.clearRect(
                0, 0,
                maskCanvasRef.current.width,
                maskCanvasRef.current.height
            );
            
            if (index !== undefined) {
                setHistoryIndex(index);
                setCurrentHistoryItem(history[index]);
                if (history[index] && !history[index].isOriginal) {
                    setLastNonOriginalItem(history[index]);
                }
            }
        };
        img.src = imageSrc;
    };
    
    const handleUndo = () => {
        if (historyIndex > 0) {
            const newIndex = historyIndex - 1;
            setHistoryIndex(newIndex);
            setCurrentHistoryItem(history[newIndex]);
            loadImageToCanvas(history[newIndex].processedImage);
            
            if (mode === 'original') {
                setMode('brush');
                maskCanvasRef.current.style.display = 'block';
            }
            
            const nonOriginalItems = history.filter(item => !item.isOriginal);
            const currentNonOriginalIndex = nonOriginalItems.findIndex(item => 
                item.id === history[newIndex].id);
            
            if (currentNonOriginalIndex >= 0) {
                setHistoryPageIndex(Math.floor(currentNonOriginalIndex / HISTORY_TABS_PER_PAGE));
            }
            
            if (!history[newIndex].isOriginal) {
                setLastNonOriginalItem(history[newIndex]);
            }
        }
    };
    
    const handleRedo = () => {
        if (historyIndex < history.length - 1) {
            const newIndex = historyIndex + 1;
            setHistoryIndex(newIndex);
            setCurrentHistoryItem(history[newIndex]);
            loadImageToCanvas(history[newIndex].processedImage);
            
            if (mode === 'original') {
                setMode('brush');
                maskCanvasRef.current.style.display = 'block';
            }
            
            const nonOriginalItems = history.filter(item => !item.isOriginal);
            const currentNonOriginalIndex = nonOriginalItems.findIndex(item => 
                item.id === history[newIndex].id);
            
            if (currentNonOriginalIndex >= 0) {
                setHistoryPageIndex(Math.floor(currentNonOriginalIndex / HISTORY_TABS_PER_PAGE));
            }
            
            if (!history[newIndex].isOriginal) {
                setLastNonOriginalItem(history[newIndex]);
            }
        }
    };

    // View toggles
    const toggleOriginalView = () => {
        if (mode === 'brush' || mode === 'sam') {
            setMode('original');
            maskCanvasRef.current.style.display = 'none';
            loadImageToCanvas(initialImage);
        } else {
            setMode('brush');
            maskCanvasRef.current.style.display = 'block';
            
            const nonOriginalItems = history.filter(item => !item.isOriginal);
            
            if (nonOriginalItems.length > 0) {
                const lastEditedItem = nonOriginalItems[nonOriginalItems.length - 1];
                const lastEditIndex = history.findIndex(item => item.id === lastEditedItem.id);
                
                setHistoryIndex(lastEditIndex);
                setCurrentHistoryItem(lastEditedItem);
                loadImageToCanvas(lastEditedItem.processedImage);
                
                const lastEditedItemIndex = nonOriginalItems.length - 1;
                setHistoryPageIndex(Math.floor(lastEditedItemIndex / HISTORY_TABS_PER_PAGE));
            } else {
                setMode('original');
                maskCanvasRef.current.style.display = 'none';
            }
        }
    };

    // Download current canvas
    const handleDownload = () => {
        const currentCanvasState = canvasRef.current.toDataURL('image/png');
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const link = document.createElement('a');
        link.download = `powerpaint-${timestamp}.png`;
        link.href = currentCanvasState;
        link.click();
    };

    // Delete confirmation
    const handleDeleteTab = (tabId) => {
        setTabToDelete(tabId);
        setShowDeleteConfirmation(true);
    };
    
    const handleConfirmDelete = () => {
        if (!tabToDelete) return;
        
        const tabIndex = history.findIndex(item => item.id === tabToDelete);
        if (tabIndex === -1 || history[tabIndex].isOriginal) {
            setShowDeleteConfirmation(false);
            setTabToDelete(null);
            return;
        }
        
        const newHistory = history.filter(item => item.id !== tabToDelete);
        
        let newHistoryIndex = historyIndex;
        if (tabIndex < historyIndex) {
            newHistoryIndex--;
        } else if (tabIndex === historyIndex) {
            newHistoryIndex = Math.max(0, historyIndex - 1);
        }
        
        setHistory(newHistory);
        setHistoryIndex(newHistoryIndex);
        setCurrentHistoryItem(newHistory[newHistoryIndex]);
        
        if (tabToDelete === lastNonOriginalItem?.id) {
            const newLastNonOriginal = newHistory.slice().reverse().find(item => !item.isOriginal);
            setLastNonOriginalItem(newLastNonOriginal || null);
        }
        
        if (mode === 'original') {
            loadImageToCanvas(initialImage);
        } else {
            loadImageToCanvas(newHistory[newHistoryIndex].processedImage);
        }
        
        setShowDeleteConfirmation(false);
        setTabToDelete(null);
    };

    const isBrushDisabled = () => {
        return mode === 'original' || isLoading || isCanvasLocked || (isZoomed && !zoomDrawMode);
    };

    return (
        <div className="fixed inset-0 bg-gray-50" ref={containerRef}>
            {/* Top navbar */}
            <div className="bg-white border-b border-gray-200 py-2 px-3 md:px-4 flex justify-between items-center">
                <div className="flex items-center gap-2">
                    <button 
                        onClick={onReset} 
                        className="text-gray-700 hover:text-gray-900"
                        title="Back to Upload"
                    >
                        <ChevronLeft className="w-4 h-4" />
                    </button>
                    <h1 className="text-base md:text-xl font-medium text-gray-900">PowerPaint Editor</h1>
                </div>
                
                <div className="flex items-center gap-2">
                    {isMobile ? (
                        <button 
                            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} 
                            className="p-1.5 rounded-full text-gray-700 hover:bg-gray-100"
                        >
                            <Menu className="w-4 h-4" />
                        </button>
                    ) : (
                        <div className="flex items-center gap-2">
                            <button 
                                onClick={toggleCanvasLock} 
                                className={`p-1.5 rounded-full ${isCanvasLocked ? 'bg-gray-200' : 'hover:bg-gray-100'}`}
                                title="Toggle Canvas Lock (L)"
                            >
                                {isCanvasLocked ? (
                                    <Lock className="w-4 h-4 text-gray-700" />
                                ) : (
                                    <Unlock className="w-4 h-4 text-gray-700" />
                                )}
                            </button>
                            <button 
                                onClick={() => {
                                    if (!showHistory) {
                                        setShowHistory(true);
                                        setHistoryMinimized(false);
                                    } else {
                                        setShowHistory(false);
                                    }
                                }} 
                                className={`p-1.5 rounded-full ${showHistory ? 'bg-gray-200' : 'hover:bg-gray-100'}`}
                                title="Toggle History Panel (H)"
                            >
                                <svg className="w-4 h-4 text-gray-700" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M12 8V12L15 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                                    <path d="M21 12C21 16.9706 16.9706 21 12 21C7.02944 21 3 16.9706 3 12C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12Z" stroke="currentColor" strokeWidth="2"/>
                                </svg>
                            </button>
                            <button 
                                onClick={() => setShowZoomControls(!showZoomControls)} 
                                className={`p-1.5 rounded-full ${showZoomControls ? 'bg-gray-200' : 'hover:bg-gray-100'}`}
                                title="Toggle Zoom Controls (Z)"
                            >
                                <ZoomIn className="w-4 h-4 text-gray-700" />
                            </button>
                            <button 
                                onClick={() => setShowInstructions(!showInstructions)} 
                                className={`p-1.5 rounded-full ${showInstructions ? 'bg-gray-200' : 'hover:bg-gray-100'}`}
                                title="Show Instructions (I)"
                            >
                                <svg className="w-4 h-4 text-gray-700" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2"/>
                                    <path d="M12 7V12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                                    <circle cx="12" cy="16" r="1" fill="currentColor"/>
                                </svg>
                            </button>
                            <button
                                onClick={() => setShowSettings(!showSettings)}
                                className={`p-1.5 rounded-full ${showSettings ? 'bg-gray-200' : 'hover:bg-gray-100'}`}
                                title="Show Settings (S)"
                            >
                                <Settings className="w-4 h-4 text-gray-700" />
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Mobile menu dropdown */}
            {isMobile && isMobileMenuOpen && (
                <div className="absolute top-10 right-0 z-50 bg-white shadow-lg border-l border-t border-gray-200 w-40 rounded-bl-lg">
                    <div className="p-1.5">
                        <button 
                            onClick={() => {
                                toggleCanvasLock();
                                setIsMobileMenuOpen(false);
                            }} 
                            className="w-full text-left px-2 py-1.5 text-xs hover:bg-gray-100 rounded flex items-center gap-1.5"
                        >
                            {isCanvasLocked ? (
                                <Lock className="w-3.5 h-3.5 text-gray-700" />
                            ) : (
                                <Unlock className="w-3.5 h-3.5 text-gray-700" />
                            )}
                            {isCanvasLocked ? 'Unlock Canvas' : 'Lock Canvas'}
                        </button>
                        <button 
                            onClick={() => {
                                if (!showHistory) {
                                    setShowHistory(true);
                                    setHistoryMinimized(false);
                                } else {
                                    setShowHistory(false);
                                }
                                setIsMobileMenuOpen(false);
                            }} 
                            className="w-full text-left px-2 py-1.5 text-xs hover:bg-gray-100 rounded flex items-center gap-1.5"
                        >
                            <svg className="w-3.5 h-3.5 text-gray-700" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path d="M12 8V12L15 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                                <path d="M21 12C21 16.9706 16.9706 21 12 21C7.02944 21 3 16.9706 3 12C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12Z" stroke="currentColor" strokeWidth="2"/>
                            </svg>
                            History
                        </button>
                        <button 
                            onClick={() => {
                                setShowZoomControls(!showZoomControls);
                                setIsMobileMenuOpen(false);
                            }} 
                            className="w-full text-left px-2 py-1.5 text-xs hover:bg-gray-100 rounded flex items-center gap-1.5"
                        >
                            <ZoomIn className="w-3.5 h-3.5 text-gray-700" />
                            Zoom Controls
                        </button>
                        <button 
                            onClick={() => {
                                setShowInstructions(!showInstructions);
                                setIsMobileMenuOpen(false);
                            }} 
                            className="w-full text-left px-2 py-1.5 text-xs hover:bg-gray-100 rounded flex items-center gap-1.5"
                        >
                            <svg className="w-3.5 h-3.5 text-gray-700" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2"/>
                                <path d="M12 7V12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                                <circle cx="12" cy="16" r="1" fill="currentColor"/>
                            </svg>
                            Instructions
                        </button>
                        <button 
                            onClick={() => {
                                handleDownload();
                                setIsMobileMenuOpen(false);
                            }} 
                            className="w-full text-left px-2 py-1.5 text-xs hover:bg-gray-100 rounded flex items-center gap-1.5"
                            disabled={isLoading}
                        >
                            <Download className="w-3.5 h-3.5" />
                            Download
                        </button>
                        <button 
                            onClick={() => {
                                toggleOriginalView();
                                setIsMobileMenuOpen(false);
                            }} 
                            className="w-full text-left px-2 py-1.5 text-xs hover:bg-gray-100 rounded flex items-center gap-1.5"
                            disabled={isLoading}
                        >
                            <Eye className="w-3.5 h-3.5" />
                            {mode === 'original' ? 'Exit View' : 'Original'}
                        </button>
                        <button 
                            onClick={() => {
                                setShowSettings(!showSettings);
                                setIsMobileMenuOpen(false);
                            }} 
                            className="w-full text-left px-2 py-1.5 text-xs hover:bg-gray-100 rounded flex items-center gap-1.5"
                        >
                            <Settings className="w-3.5 h-3.5 text-gray-700" />
                            Settings
                        </button>
                    </div>
                </div>
            )}

            {/* Main content area with canvas */}
            <div className="flex flex-1 h-[calc(100vh-64px)]">
                <div className="flex-1 flex items-center justify-center relative p-2 md:p-4">
                    <div 
                        className="relative overflow-hidden" 
                        ref={canvasContainerRef}
                        onMouseDown={isZoomed ? startPanning : undefined}
                        onMouseMove={isZoomed ? handlePanning : undefined}
                        onMouseUp={isZoomed ? stopPanning : undefined}
                        onMouseLeave={isZoomed ? stopPanning : undefined}
                        onTouchStart={isZoomed ? startPanning : undefined}
                        onTouchMove={isZoomed ? handlePanning : undefined}
                        onTouchEnd={isZoomed ? stopPanning : undefined}
                        onTouchCancel={isZoomed ? stopPanning : undefined}
                    >
                        <div
                            style={{
                                transform: isZoomed ? 
                                    `scale(${1 + (zoomLevel * 0.1)}) translate(${-panPosition.x}px, ${-panPosition.y}px)` : 
                                    'none',
                                transformOrigin: 'center',
                                transition: isPanning ? 'none' : 'transform 0.2s ease-out'
                            }}
                        >
                            <canvas 
                                ref={canvasRef} 
                                className="rounded-lg"
                                style={{ 
                                    boxShadow: "0 2px 8px rgba(0, 0, 0, 0.1)", 
                                    display: "block" 
                                }}
                            />
                            <canvas
                                ref={maskCanvasRef}
                                className="absolute top-0 left-0 rounded-lg"
                                onMouseDown={(!isZoomed || zoomDrawMode) ? startDrawing : undefined}
                                onMouseMove={(!isZoomed || zoomDrawMode) ? draw : undefined}
                                onMouseUp={(!isZoomed || zoomDrawMode) ? stopDrawing : undefined}
                                onMouseLeave={(!isZoomed || zoomDrawMode) ? stopDrawing : undefined}
                                onTouchStart={(!isZoomed || zoomDrawMode) ? startDrawing : undefined}
                                onTouchMove={(!isZoomed || zoomDrawMode) ? draw : undefined}
                                onTouchEnd={(!isZoomed || zoomDrawMode) ? stopDrawing : undefined}
                                onTouchCancel={(!isZoomed || zoomDrawMode) ? stopDrawing : undefined}
                                onContextMenu={(e) => e.preventDefault()}
                                style={{ 
                                    cursor: isCanvasLocked ? 'not-allowed' : 
                                            (isZoomed && isPanning) ? 'grabbing' :
                                            (isZoomed && !zoomDrawMode) ? 'grab' :
                                            mode === 'brush' ? 'crosshair' : 
                                            mode === 'sam' ? 'pointer' : 'not-allowed', 
                                    display: "block",
                                    pointerEvents: isLoading ? 'none' : 'auto'
                                }}
                            />
                        </div>
                        
                        {/* Canvas Lock Overlay */}
                        {isCanvasLocked && (
                            <div className="absolute inset-0 bg-black bg-opacity-20 flex items-center justify-center rounded-lg pointer-events-none">
                                <div className="bg-black bg-opacity-70 text-white px-4 py-2 rounded-lg flex items-center gap-2">
                                    <Lock className="w-5 h-5" />
                                    <span>Canvas Locked (Press L to unlock)</span>
                                </div>
                            </div>
                        )}
                        
                        {/* Zoom mode overlay */}
                        {isZoomed && !isPanning && !zoomDrawMode && (
                            <div className="absolute inset-0 bg-black bg-opacity-10 flex items-center justify-center rounded-lg pointer-events-none">
                                <div className="bg-black bg-opacity-70 text-white px-4 py-2 rounded-lg flex items-center gap-2">
                                    <span>Zoom Mode (Click and drag to pan)</span>
                                </div>
                            </div>
                        )}
                        
                        {/* Zoom controls */}
                        {showZoomControls && (
                            <div className="absolute bottom-4 right-4 bg-white rounded-lg shadow-lg z-10">
                                <div className="p-2 border-b border-gray-100 flex justify-between items-center">
                                    <span className="text-xs font-medium text-gray-700">
                                        Zoom: {getZoomPercentage(zoomLevel)}%
                                    </span>
                                    <button
                                        onClick={() => setShowZoomControls(false)}
                                        className="text-gray-500 hover:text-gray-700 p-0.5"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                                <div className="p-2 flex flex-col gap-2">
                                    <button
                                        onClick={handleZoomIn}
                                        disabled={zoomLevel >= MAX_ZOOM_LEVEL}
                                        className={`flex items-center justify-center p-1.5 rounded text-xs ${
                                            zoomLevel >= MAX_ZOOM_LEVEL
                                                ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                                                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                        }`}
                                    >
                                        <Plus className="w-3 h-3 mr-1" /> Zoom In
                                    </button>
                                    <button
                                        onClick={handleZoomOut}
                                        disabled={zoomLevel <= 0}
                                        className={`flex items-center justify-center p-1.5 rounded text-xs ${
                                            zoomLevel <= 0
                                                ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                                                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                        }`}
                                    >
                                        <Minus className="w-3 h-3 mr-1" /> Zoom Out
                                    </button>
                                    <button
                                        onClick={handleResetZoom}
                                        disabled={zoomLevel === 0}
                                        className={`flex items-center justify-center p-1.5 rounded text-xs ${
                                            zoomLevel === 0
                                                ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                                                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                        }`}
                                    >
                                        Reset Zoom
                                    </button>
                                    {isZoomed && (
                                        <button
                                            onClick={() => setZoomDrawMode(!zoomDrawMode)}
                                            className={`flex items-center justify-center p-1.5 rounded text-xs ${
                                                zoomDrawMode
                                                    ? 'bg-[#abf134] text-black'
                                                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                            }`}
                                        >
                                            {zoomDrawMode ? 'Pan Mode' : 'Draw Mode'}
                                        </button>
                                    )}
                                </div>
                                <div className="p-2 pt-0 text-xs text-gray-500">
                                    Shift+Scroll to adjust zoom level
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Brush size indicator */}
                    {showBrushSizeIndicator && mode === 'brush' && !isLoading && (
                        <div className="fixed top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 z-40 pointer-events-none">
                            <div className="flex flex-col items-center">
                                <div 
                                    className="rounded-full bg-red-500 bg-opacity-30 border-2 border-white shadow-lg mb-2"
                                    style={{ 
                                        width: `${brushSize * 2}px`, 
                                        height: `${brushSize * 2}px`,
                                    }}
                                ></div>
                                <div className="bg-black bg-opacity-70 text-white px-3 py-1 rounded-lg text-sm">
                                    Brush: {brushSize}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* History panel - simplified version to fix blank screen issue */}
                    {showHistory && (
                        <div className="absolute top-3 left-3 w-64 bg-white rounded-md shadow-md overflow-hidden border border-gray-100 z-50">
                            <div className="flex justify-between items-center p-1.5 bg-gray-50 border-b border-gray-100">
                                <h3 className="text-xs font-medium text-gray-700">Edit History</h3>
                                <div className="flex items-center">
                                    <button 
                                        onClick={() => setHistoryMinimized(!historyMinimized)} 
                                        className="text-gray-500 hover:text-gray-700 p-1"
                                    >
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                            <path d={historyMinimized ? "M19 9l-7 7-7-7" : "M5 15l7-7 7 7"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                                        </svg>
                                    </button>
                                    <button 
                                        onClick={() => setShowHistory(false)} 
                                        className="text-gray-500 hover:text-gray-700 p-1 ml-0.5"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            </div>
                            
                            <div className={`${historyMinimized ? 'hidden' : 'block'} p-2 max-h-60 overflow-y-auto`}>
                                {/* Original thumbnail */}
                                <div className="mb-2 flex justify-between items-center">
                                    <div 
                                        className={`relative cursor-pointer rounded overflow-hidden ${
                                            mode === 'original' ? 'ring-2 ring-[#abf134]' : ''
                                        }`}
                                        onClick={() => {
                                            setMode('original');
                                            if (maskCanvasRef.current) maskCanvasRef.current.style.display = 'none';
                                            loadImageToCanvas(initialImage);
                                        }}
                                    >
                                        <img
                                            src={initialImage}
                                            alt="Original"
                                            className="w-16 h-12 object-cover rounded"
                                        />
                                        <div className="absolute bottom-0 left-0 right-0 bg-black bg-opacity-50 text-white text-xs text-center py-0.5">
                                            Original
                                        </div>
                                    </div>
                                    
                                    {/* Pagination controls */}
                                    <div className="flex items-center gap-1">
                                        <button
                                            className="p-1 rounded text-gray-600 hover:bg-gray-100"
                                            onClick={() => {
                                                if (historyPageIndex > 0) setHistoryPageIndex(historyPageIndex - 1);
                                            }}
                                            disabled={historyPageIndex === 0}
                                        >
                                            <ChevronLeft className="w-4 h-4" />
                                        </button>
                                        
                                        <span className="text-xs text-gray-500">
                                            {historyPageIndex + 1} / {Math.max(1, Math.ceil(history.filter(item => !item.isOriginal).length / HISTORY_TABS_PER_PAGE))}
                                        </span>
                                        
                                        <button
                                            className="p-1 rounded text-gray-600 hover:bg-gray-100"
                                            onClick={() => {
                                                const nonOriginalItems = history.filter(item => !item.isOriginal);
                                                const totalPages = Math.ceil(nonOriginalItems.length / HISTORY_TABS_PER_PAGE);
                                                if (historyPageIndex < totalPages - 1) setHistoryPageIndex(historyPageIndex + 1);
                                            }}
                                        >
                                            <ChevronRight className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                                
                                {/* History thumbnails */}
                                <div className="grid grid-cols-2 gap-2">
                                    {history.filter(item => !item.isOriginal)
                                        .slice(historyPageIndex * HISTORY_TABS_PER_PAGE, (historyPageIndex + 1) * HISTORY_TABS_PER_PAGE)
                                        .map((item) => {
                                            const index = history.findIndex(h => h.id === item.id);
                                            const isSelected = currentHistoryItem && currentHistoryItem.id === item.id && mode !== 'original';
                                            
                                            return (
                                                <div
                                                    key={item.id}
                                                    className={`relative cursor-pointer rounded overflow-hidden ${isSelected ? 'ring-2 ring-[#abf134]' : ''}`}
                                                    onClick={() => {
                                                        if (mode === 'original') {
                                                            setMode('brush');
                                                            if (maskCanvasRef.current) maskCanvasRef.current.style.display = 'block';
                                                        }
                                                        setHistoryIndex(index);
                                                        setCurrentHistoryItem(item);
                                                        loadImageToCanvas(item.processedImage);
                                                    }}
                                                >
                                                    <img
                                                        src={item.processedImage}
                                                        alt={`Edit ${index}`}
                                                        className="w-full h-16 object-cover rounded"
                                                    />
                                                    
                                                    <button
                                                        className="absolute top-0 right-0 bg-black bg-opacity-50 text-white p-0.5 rounded-bl"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleDeleteTab(item.id);
                                                        }}
                                                    >
                                                        <X className="h-3 w-3" />
                                                    </button>
                                                    
                                                    <div className="absolute top-0 left-0 bg-black bg-opacity-50 text-white text-xs px-1">
                                                        {index}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                </div>
                                
                                {history.filter(item => !item.isOriginal).length === 0 && (
                                    <div className="text-center py-4 text-xs text-gray-500">
                                        No edits yet. Paint an area to generate a new version.
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Instructions modal */}
                    {showInstructions && (
                        <div className={`fixed ${isMobile ? 'inset-4 z-50' : 'top-3 right-3 w-64'} bg-white rounded-md shadow-md overflow-hidden border border-gray-100`}>
                            <div className="flex justify-between items-center p-1.5 bg-gray-50 border-b border-gray-100">
                                <h3 className="text-xs font-medium text-gray-700">Instructions</h3>
                                <div className="flex items-center">
                                    <button 
                                        onClick={() => setShowInstructions(false)} 
                                        className="text-gray-500 hover:text-gray-700 p-1"
                                        title="Close"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            </div>
                            
                            <div className={`p-3 ${isMobile ? 'max-h-[60vh]' : 'max-h-[70vh]'} overflow-y-auto`}>
                                <div className="mb-3">
                                    <h4 className="text-xs font-medium text-gray-700 mb-1.5">How to use:</h4>
                                    <ol className="list-decimal ml-4 space-y-0.5 text-xs text-gray-600">
                                        <li>Use the brush to paint over areas you want to remove or modify</li>
                                        <li>Or use SAM mode to select objects by clicking points</li>
                                        <li>Adjust brush size as needed using the slider or shortcuts</li>
                                        <li>Enter a prompt describing what you want to generate</li>
                                        <li>Use the zoom controls (Z key) to zoom in on details</li>
                                        <li>When zoomed in, drag the canvas to pan around</li>
                                        <li>Use the history panel to review previous edits</li>
                                        <li>Press L to lock/unlock canvas to prevent accidental drawing</li>
                                    </ol>
                                </div>
                                
                                <div className="mb-3">
                                    <h4 className="text-xs font-medium text-gray-700 mb-1.5">Model Options:</h4>
                                    <ul className="list-disc ml-4 space-y-0.5 text-xs text-gray-600">
                                        <li><span className="font-medium">SDXL:</span> Best overall quality</li>
                                        <li><span className="font-medium">Realistic Vision:</span> Photorealistic results</li>
                                        <li><span className="font-medium">Deliberate:</span> Detailed, artistic results</li>
                                    </ul>
                                </div>
                                
                                {!isMobile && (
                                    <div>
                                        <h4 className="text-xs font-medium text-gray-700 mb-1.5">Keyboard Shortcuts:</h4>
                                        <div className="grid grid-cols-2 gap-1 text-xs">
                                            <div className="text-gray-600">Undo</div>
                                            <div className="font-medium">Ctrl/Cmd + Z</div>
                                            <div className="text-gray-600">Redo</div>
                                            <div className="font-medium">Ctrl/Cmd + Y</div>
                                            <div className="text-gray-600">Toggle History</div>
                                            <div className="font-medium">H</div>
                                            <div className="text-gray-600">Lock/Unlock Canvas</div>
                                            <div className="font-medium">L</div>
                                            <div className="text-gray-600">Zoom Controls</div>
                                            <div className="font-medium">Z</div>
                                            <div className="text-gray-600">Original View</div>
                                            <div className="font-medium">O</div>
                                            <div className="text-gray-600">Instructions</div>
                                            <div className="font-medium">I</div>
                                            <div className="text-gray-600">Toggle Mode</div>
                                            <div className="font-medium">M</div>
                                            <div className="text-gray-600">Settings</div>
                                            <div className="font-medium">S</div>
                                            <div className="text-gray-600">Download</div>
                                            <div className="font-medium">D</div>
                                            <div className="text-gray-600">Brush Size +</div>
                                            <div className="font-medium">Shift + +</div>
                                            <div className="text-gray-600">Brush Size -</div>
                                            <div className="font-medium">Shift + -</div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Settings panel */}
                    {showSettings && (
                        <div className="absolute top-3 right-3 bg-white p-4 rounded-lg shadow-lg border border-gray-200 w-80 z-20">
                            <div className="flex justify-between items-center mb-4">
                                <h3 className="font-medium">Advanced Settings</h3>
                                <button 
                                    onClick={() => setShowSettings(false)} 
                                    className="text-gray-500 hover:text-gray-700"
                                >
                                    <X className="h-5 w-5" />
                                </button>
                            </div>
                            <div className="space-y-4">
                                <div>
                                    <label className="text-sm font-medium text-gray-700">Model Type</label>
                                    <select
                                        value={modelType}
                                        onChange={(e) => setModelType(e.target.value)}
                                        className="w-full mt-1 border border-gray-300 rounded-md px-3 py-2"
                                    >
                                        <option value="sdxl">SDXL (Best Quality)</option>
                                        <option value="realistic_vision">Realistic Vision (Photorealistic)</option>
                                        <option value="deliberate">Deliberate (Detailed)</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-sm font-medium text-gray-700">Steps: {steps}</label>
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
                                    <label className="text-sm font-medium text-gray-700">Strength: {strength}</label>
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
                                    <label className="text-sm font-medium text-gray-700">Guidance Scale: {guidanceScale}</label>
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
                                    <label className="text-sm font-medium text-gray-700">Seed</label>
                                    <input
                                        type="number"
                                        value={seed}
                                        onChange={(e) => setSeed(parseInt(e.target.value))}
                                        className="w-full p-2 border rounded"
                                    />
                                </div>
                                <div>
                                    <label className="text-sm font-medium text-gray-700">Negative Prompt</label>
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

                    {/* Processing overlay */}
                    {isLoading && (
                        <div className="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                            <div className="bg-white rounded-lg px-6 py-3 shadow-lg flex items-center gap-3">
                                <svg className="animate-spin h-5 w-5 text-gray-800" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                </svg>
                                <span className="text-gray-800 font-medium">Processing...</span>
                            </div>
                        </div>
                    )}

                    {/* Delete Confirmation Dialog */}
                    {showDeleteConfirmation && (
                        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                            <div className="bg-white rounded-md shadow-md p-4 md:p-5 max-w-xs w-full mx-4 space-y-3">
                                <h3 className="text-sm font-medium text-gray-900">Delete Tab</h3>
                                <p className="text-gray-600 text-xs leading-relaxed">
                                    Are you sure you want to delete this tab? This action cannot be undone.
                                </p>
                                <div className="flex flex-col space-y-3">
                                    {!isMobile && (
                                        <div className="text-xs text-gray-500 self-start">
                                            <span className="inline-block bg-gray-100 rounded px-1.5 py-0.5 mr-1.5 font-mono text-2xs">Enter</span> to confirm
                                            <span className="ml-2 inline-block bg-gray-100 rounded px-1.5 py-0.5 mr-1.5 font-mono text-2xs">Esc</span> to cancel
                                        </div>
                                    )}
                                    <div className="flex justify-end space-x-2">
                                        <button
                                            onClick={() => {
                                                setShowDeleteConfirmation(false);
                                                setTabToDelete(null);
                                            }}
                                            className="px-3 py-1.5 text-xs border border-gray-300 rounded text-gray-700 hover:bg-gray-50"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            onClick={handleConfirmDelete}
                                            className="px-3 py-1.5 text-xs bg-red-600 rounded text-white hover:bg-red-700"
                                        >
                                            Delete
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Absolute-positioned history sidebar/tabs */}
                    <div className="absolute top-4 left-4">
                        <div className="flex gap-2">
                            {history.length > 0 && !showHistory && (
                                history.slice(0, 5).map((item) => (
                                    <div
                                        key={item.id}
                                        className="relative cursor-pointer group"
                                        onClick={() => {
                                            if (item.isOriginal) {
                                                setMode('original');
                                                maskCanvasRef.current.style.display = 'none';
                                            } else {
                                                if (mode === 'original') {
                                                    setMode('brush');
                                                    maskCanvasRef.current.style.display = 'block';
                                                }
                                                const index = history.findIndex(h => h.id === item.id);
                                                setHistoryIndex(index);
                                                setCurrentHistoryItem(item);
                                                setLastNonOriginalItem(item.isOriginal ? lastNonOriginalItem : item);
                                            }
                                            
                                            loadImageToCanvas(item.processedImage);
                                        }}
                                    >
                                        <img
                                            src={item.processedImage}
                                            alt={item.isOriginal ? "Original" : "History"}
                                            className={`w-20 h-16 object-cover rounded border ${
                                                (currentHistoryItem && currentHistoryItem.id === item.id && mode !== 'original') || 
                                                (item.isOriginal && mode === 'original')
                                                    ? 'border-[#abf134] shadow-md' 
                                                    : 'border-gray-200'
                                            }`}
                                        />
                                        {item.isOriginal && (
                                            <div className="absolute bottom-0 left-0 right-0 bg-black bg-opacity-50 text-white text-xs text-center py-1">
                                                Original
                                            </div>
                                        )}
                                    </div>
                                ))
                            )}
                            
                            {history.length > 5 && !showHistory && (
                                <button
                                    onClick={() => {
                                        setShowHistory(true);
                                        setHistoryMinimized(false);
                                    }}
                                    className="w-20 h-16 flex items-center justify-center border border-gray-200 rounded bg-white hover:bg-gray-50"
                                >
                                    <div className="text-gray-500 text-xs text-center">
                                        +{history.length - 5} more
                                    </div>
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Bottom toolbar */}
            <div className="fixed bottom-0 left-0 right-0 h-20 md:h-16 flex items-center justify-center gap-4 bg-white border-t border-gray-100 px-4">
                <div className="flex items-center gap-4 overflow-x-auto hide-scrollbar">
                    {!isMobile && (
                        <>
                            <button
                                onClick={handleUndo}
                                disabled={historyIndex <= 0 || mode === 'original' || isLoading}
                                className={`flex items-center gap-2 px-3 py-2 rounded ${
                                    historyIndex <= 0 || mode === 'original' || isLoading
                                        ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                                        : 'bg-[#abf134] text-black hover:bg-[#9ed830]'
                                }`}
                                title="Undo (Ctrl/Cmd+Z)"
                            >
                                <Undo className="w-4 h-4" />
                                Undo
                            </button>

                            <button
                                onClick={handleRedo}
                                disabled={historyIndex >= history.length - 1 || mode === 'original' || isLoading}
                                className={`flex items-center gap-2 px-3 py-2 rounded ${
                                    historyIndex >= history.length - 1 || mode === 'original' || isLoading
                                        ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                                        : 'bg-[#abf134] text-black hover:bg-[#9ed830]'
                                }`}
                                title="Redo (Ctrl/Cmd+Y)"
                            >
                                <Redo className="w-4 h-4" />
                                Redo
                            </button>
                        </>
                    )}

                    <div className={`flex items-center gap-2 ${isBrushDisabled() ? 'opacity-50' : ''}`}>
                        <span className="text-sm hidden md:inline">Brush Size</span>
                        <input
                            type="range"
                            min="1"
                            max="50"
                            value={brushSize}
                            onChange={(e) => setBrushSize(parseInt(e.target.value))}
                            className="w-24 md:w-32"
                            disabled={isBrushDisabled()}
                        />
                        <span className="text-sm">{brushSize}</span>
                    </div>

                    <button
                        onClick={() => setMode(mode === 'brush' ? 'sam' : 'brush')}
                        className={`flex items-center gap-2 px-3 py-2 rounded ${mode === 'sam' ? 'bg-[#abf134] text-black' : 'bg-white border border-gray-200'}`}
                        title="Toggle SAM/Brush Mode (M)"
                    >
                        <Wand2 className="w-4 h-4" />
                        {mode === 'sam' ? 'SAM Mode' : 'Brush Mode'}
                    </button>

                    {mode === 'sam' && samPoints.length > 0 && (
                        <button
                            onClick={generateSamMask}
                            className="flex items-center gap-2 px-3 py-2 bg-[#abf134] text-black rounded hover:bg-[#9ed830]"
                        >
                            Generate Mask
                        </button>
                    )}

                    <input
                        type="text"
                        placeholder="Enter prompt..."
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        className="px-3 py-2 border border-gray-200 rounded w-40 md:w-64"
                    />

                    <button
                        onClick={handleInpaint}
                        disabled={!prompt || isLoading}
                        className={`flex items-center gap-2 px-3 py-2 rounded ${prompt ? 'bg-[#abf134] text-black hover:bg-[#9ed830]' : 'bg-gray-100 text-gray-400 cursor-not-allowed'}`}
                    >
                        {isLoading ? 'Processing...' : 'Generate'}
                    </button>

                    {!isMobile && (
                        <button
                            onClick={handleDownload}
                            className="flex items-center gap-2 px-3 py-2 bg-[#abf134] text-black rounded hover:bg-[#9ed830]"
                            title="Download (D)"
                        >
                            <Download className="w-4 h-4" />
                            Download
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default PowerPaintEditor;