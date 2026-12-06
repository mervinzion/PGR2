import React, { useState, useRef, useEffect } from 'react';
import { Download, Undo, Redo, Eye, ChevronLeft, X, Plus, Minus, Menu, Lock, Unlock, MessageSquare, ZoomIn } from 'lucide-react';
import {
    // Constants
    TABS_PER_PAGE,
    MAX_ZOOM_LEVEL,
    // Utility Functions
    getZoomPercentage,
    drawPoint,
    drawLine,
    backupMaskCanvas,
    restoreMaskCanvas,
    scrollTabIntoView,
    animateScroll,
    getCanvasCoordinates,
    createCustomStyles,
    // UI Components
    ContextMenu,
    InstructionsModal,
    FeedbackDialog,
    DeleteConfirmationDialog,
    ZoomControls,
    HistoryPanel,
    MobileMenu,
    BrushSizeIndicator,
    ProcessingOverlay
} from './Editor_s';

const Editor = ({ initialImage, onReset }) => {
    const [isLoading, setIsLoading] = useState(false);
    const [mode, setMode] = useState('brush');
    const [brushSize, setBrushSize] = useState(20);
    const [isDrawing, setIsDrawing] = useState(false);
    const [history, setHistory] = useState([]);
    const [historyIndex, setHistoryIndex] = useState(0);
    const [currentHistoryItem, setCurrentHistoryItem] = useState(null);
    const [showHistory, setShowHistory] = useState(false);
    const [historyMinimized, setHistoryMinimized] = useState(true);
    const [showInstructions, setShowInstructions] = useState(false);
    const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
    const [tabToDelete, setTabToDelete] = useState(null);
    const [showContextMenu, setShowContextMenu] = useState(false);
    const [contextMenuPosition, setContextMenuPosition] = useState({ x: 0, y: 0 });
    const [isDraggingContextMenu, setIsDraggingContextMenu] = useState(false);
    const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
    const [showBrushSizeIndicator, setShowBrushSizeIndicator] = useState(false);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [isMobile, setIsMobile] = useState(false);
    const [isCanvasLocked, setIsCanvasLocked] = useState(false);
    const [showFeedbackDialog, setShowFeedbackDialog] = useState(false);
    // State for pagination
    const [historyPageIndex, setHistoryPageIndex] = useState(0);
    // State to remember the last non-original item when viewing original
    const [lastNonOriginalItem, setLastNonOriginalItem] = useState(null);
    
    // State for zoom functionality
    const [zoomLevel, setZoomLevel] = useState(0); // 0 = 100%, 1 = 110%, 2 = 120%, etc.
    const [isZoomed, setIsZoomed] = useState(false);
    const [isPanning, setIsPanning] = useState(false);
    const [panPosition, setPanPosition] = useState({ x: 0, y: 0 });
    const [lastPanPos, setLastPanPos] = useState({ x: 0, y: 0 });
    const [showZoomControls, setShowZoomControls] = useState(false);
    const [zoomDrawMode, setZoomDrawMode] = useState(false); // Whether we're in drawing mode while zoomed
    
    const containerRef = useRef(null);
    const canvasRef = useRef(null);
    const maskCanvasRef = useRef(null);
    const contextRef = useRef(null);
    const maskContextRef = useRef(null);
    const maskBackupRef = useRef(null); // For storing mask state during processing
    const contextMenuRef = useRef(null);
    const brushIndicatorTimeoutRef = useRef(null);
    const hasDrawnRef = useRef(false); // Track if user has drawn anything
    const historyContainerRef = useRef(null); // Reference for history tabs container
    const canvasContainerRef = useRef(null); // Reference for the canvas container with padding
    
    // Reference to track the last point
    const lastPoint = useRef({ x: 0, y: 0 });

    // Append custom CSS for hiding scrollbar but allowing scrolling
    useEffect(() => {
        const style = createCustomStyles();
        document.head.appendChild(style);
        
        return () => {
            document.head.removeChild(style);
        };
    }, []);

    // Check if device is mobile
    useEffect(() => {
        const checkMobile = () => {
            setIsMobile(window.innerWidth < 768);
            
            // All screen sizes start with history hidden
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
            // Only reset pan position, but stay in zoom mode
            setPanPosition({ x: 0, y: 0 });
        }
    }, [zoomLevel]);

    useEffect(() => {
        if (!initialImage || !containerRef.current) return;

        const img = new Image();
        img.onload = () => {
            const container = containerRef.current;
            const canvas = canvasRef.current;
            const maskCanvas = maskCanvasRef.current;

            if (!container || !canvas || !maskCanvas) return;

            // Get container dimensions
            const containerWidth = window.innerWidth;
            const containerHeight = window.innerHeight - (isMobile ? 140 : 80); // Account for controls and potential toolbar height

            // Calculate scale to fit image while maintaining aspect ratio
            const scale = Math.min(
                containerWidth / img.width,
                containerHeight / img.height
            ) * (isMobile ? 0.85 : 0.9); // Add some padding, more on mobile

            // Calculate dimensions that maintain aspect ratio
            const scaledWidth = img.width * scale;
            const scaledHeight = img.height * scale;

            // Set both canvas dimensions
            [canvas, maskCanvas].forEach(c => {
                c.style.width = `${scaledWidth}px`;
                c.style.height = `${scaledHeight}px`;
                c.width = img.width;
                c.height = img.height;

                const ctx = c.getContext('2d');
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
            });

            // Draw initial image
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

    // Handle window resize to adjust canvas size
    useEffect(() => {
        const handleResize = () => {
            if (!initialImage || !containerRef.current || !canvasRef.current) return;
            
            const img = new Image();
            img.onload = () => {
                const container = containerRef.current;
                const canvas = canvasRef.current;
                const maskCanvas = maskCanvasRef.current;

                if (!container || !canvas || !maskCanvas) return;

                // Get container dimensions
                const containerWidth = window.innerWidth;
                const containerHeight = window.innerHeight - (isMobile ? 140 : 80);

                // Calculate scale to fit image while maintaining aspect ratio
                const scale = Math.min(
                    containerWidth / img.width,
                    containerHeight / img.height
                ) * (isMobile ? 0.85 : 0.9);

                // Calculate dimensions that maintain aspect ratio
                const scaledWidth = img.width * scale;
                const scaledHeight = img.height * scale;

                // Set both canvas dimensions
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
            // Calculate the page index where the current history item should appear
            const nonOriginalItems = history.filter(item => !item.isOriginal);
            const currentItemIndex = nonOriginalItems.findIndex(item => 
                currentHistoryItem && item.id === currentHistoryItem.id);
            
            if (currentItemIndex >= 0) {
                setHistoryPageIndex(Math.floor(currentItemIndex / TABS_PER_PAGE));
            }
        }
    }, [history, currentHistoryItem]);

    // Add a new function to explicitly exit zoom mode - UPDATED
    const exitZoomMode = () => {
        console.log('Exiting zoom mode completely');
        setZoomLevel(0);
        setPanPosition({ x: 0, y: 0 });
        setIsZoomed(false); // Make absolutely sure this is set to false
        setZoomDrawMode(false);
        setShowZoomControls(false);
        
        // Add debugging log after setting the state
        console.log('Zoom mode exited, states set to:', {
            zoomLevel: 0,
            panPosition: { x: 0, y: 0 },
            isZoomed: false,
            zoomDrawMode: false,
            showZoomControls: false
        });
    };
    // Toggle canvas lock function
    const toggleCanvasLock = () => {
        setIsCanvasLocked(prev => !prev);
    };

    // Handle right-click context menu and dragging
    useEffect(() => {
        const handleContextMenu = (e) => {
            if (isMobile) return; // Skip on mobile devices
            
            e.preventDefault();
            setContextMenuPosition({ x: e.clientX, y: e.clientY });
            setShowContextMenu(true);
        };

        const handleClickOutside = (e) => {
            if (contextMenuRef.current && !contextMenuRef.current.contains(e.target)) {
                setShowContextMenu(false);
            }
        };

        const handleMouseMove = (e) => {
            if (isDraggingContextMenu) {
                const newX = e.clientX - dragOffset.x;
                const newY = e.clientY - dragOffset.y;
                
                // Keep the menu within window boundaries
                const constrainedX = Math.min(Math.max(0, newX), window.innerWidth - 270);
                const constrainedY = Math.min(Math.max(0, newY), window.innerHeight - 400);
                
                setContextMenuPosition({ 
                    x: constrainedX, 
                    y: constrainedY
                });
            }
        };

        const handleMouseUp = () => {
            setIsDraggingContextMenu(false);
        };

        // Add event listeners to document instead of just the container
        document.addEventListener('contextmenu', handleContextMenu);
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);

        return () => {
            document.removeEventListener('contextmenu', handleContextMenu);
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isMobile, isDraggingContextMenu, dragOffset]);

    // Add keyboard shortcut support
    useEffect(() => {
        const handleKeyDown = (e) => {
            // Skip shortcuts on mobile or if user is typing in an input field or delete confirmation is open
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
            
            // Check for Ctrl/Cmd + Z (Undo)
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
                e.preventDefault();
                handleUndo();
            }
            // Check for Ctrl/Cmd + Shift + Z or Ctrl/Cmd + Y (Redo)
            if ((e.ctrlKey || e.metaKey) && ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y')) {
                e.preventDefault();
                handleRedo();
            }
            // Toggle history panel with H key
            if (e.key === 'h') {
                e.preventDefault();
                // Toggle history and ensure tabs are expanded when showing
                if (!showHistory) {
                    setShowHistory(true);
                    setHistoryMinimized(false); // Always show tabs when opening with H
                } else {
                    setShowHistory(false);
                }
            }
            // Toggle canvas lock with L key
            if (e.key.toLowerCase() === 'l') {
                e.preventDefault();
                toggleCanvasLock();
            }
            // Adjust brush size with + or - keys (with Shift key)
            if ((e.key === '+' || e.key === '=') && e.shiftKey) {
                e.preventDefault();
                increaseBrushSize();
            }
            if ((e.key === '-' || e.key === '_') && e.shiftKey) {
                e.preventDefault();
                decreaseBrushSize();
            }
            
            // Toggle zoom controls with Z key - UPDATED
            if (e.key.toLowerCase() === 'z') {
                e.preventDefault();
                
                console.log('Z key pressed - Debug:');
                console.log('isZoomed:', isZoomed);
                console.log('zoomDrawMode before:', zoomDrawMode);
                console.log('showZoomControls before:', showZoomControls);
                
                if (isZoomed && !e.shiftKey) {
                    // If already zoomed and Z is pressed without Shift, toggle draw/pan mode
                    setZoomDrawMode(prev => {
                        const newDrawMode = !prev;
                        console.log('Toggling zoomDrawMode to:', newDrawMode);
                        
                        // If we're entering draw mode, hide the zoom controls
                        if (newDrawMode) {
                            console.log('Entering draw mode, hiding zoom controls');
                            setShowZoomControls(false);
                        } else {
                            console.log('Entering pan mode, showing zoom controls');
                            setShowZoomControls(true);
                        }
                        
                        return newDrawMode;
                    });
                } else if (!isZoomed) {
                    // If not zoomed, enter zoom mode and show controls
                    console.log('Entering zoom mode');
                    handleZoomIn(); // This will set zoom level and show controls
                } else if (isZoomed && e.shiftKey) {
                    // If zoomed and shift key is pressed, exit zoom mode
                    console.log('Exiting zoom mode with Shift+Z');
                    exitZoomMode();
                }
                
                // Let's also add more debugging after state update
                setTimeout(() => {
                    console.log('State after Z key handler:');
                    console.log('isZoomed:', isZoomed);
                    console.log('zoomDrawMode:', zoomDrawMode);
                    console.log('showZoomControls:', showZoomControls);
                }, 100);
            }
            
            // Navigate tabs with T and Shift+T
            if (e.key.toLowerCase() === 't' && !isLoading && history.length > 0) {
                e.preventDefault();
                
                // If history panel is not visible, show it first
                if (!showHistory) {
                    setShowHistory(true);
                    // Expand tabs if minimized
                    setHistoryMinimized(false);
                    return; // Don't navigate on first press, just show panel
                }
                
                // Only include non-original tabs for navigation
                const navigableTabs = history.filter(item => !item.isOriginal);
                if (navigableTabs.length === 0) return;
                
                let newIndex;
                if (e.shiftKey) {
                    // Navigate backward
                    const currentIdx = navigableTabs.findIndex(item => 
                        currentHistoryItem && item.id === currentHistoryItem.id);
                    newIndex = currentIdx <= 0 ? navigableTabs.length - 1 : currentIdx - 1;
                } else {
                    // Navigate forward
                    const currentIdx = navigableTabs.findIndex(item => 
                        currentHistoryItem && item.id === currentHistoryItem.id);
                    newIndex = currentIdx === -1 || currentIdx === navigableTabs.length - 1 ? 0 : currentIdx + 1;
                }
                
                // Find the actual index in the history array
                const historyTabIndex = history.findIndex(item => item.id === navigableTabs[newIndex].id);
                setHistoryIndex(historyTabIndex);
                setCurrentHistoryItem(history[historyTabIndex]);
                loadImageToCanvas(history[historyTabIndex].processedImage);
                
                // Update page index to show the selected tab
                setHistoryPageIndex(Math.floor(newIndex / TABS_PER_PAGE));
                
                // Exit original view if active
                if (mode === 'original') {
                    setMode('brush');
                    maskCanvasRef.current.style.display = 'block';
                }
            }
            
            // Delete current tab with X key
            if (e.key.toLowerCase() === 'x' && !isLoading && currentHistoryItem && !currentHistoryItem.isOriginal) {
                e.preventDefault();
                
                // If history panel is not visible, show it first
                if (!showHistory) {
                    setShowHistory(true);
                    // Expand tabs if minimized
                    setHistoryMinimized(false);
                    return; // Don't delete on first press, just show panel
                }
                
                setTabToDelete(currentHistoryItem.id);
                setShowDeleteConfirmation(true);
            }
            
            // Toggle original view with O key
            if (e.key.toLowerCase() === 'o' && !isLoading) {
                e.preventDefault();
                toggleOriginalView();
            }
            // Show instructions with I key
            if (e.key.toLowerCase() === 'i' && !isLoading) {
                e.preventDefault();
                setShowInstructions(prev => !prev);
            }
            // Download with D key
            if (e.key.toLowerCase() === 'd' && !isLoading) {
                e.preventDefault();
                handleDownload();
            }
            // Toggle shortcuts menu with S key
            if (e.key.toLowerCase() === 's' && !isLoading) {
                e.preventDefault();
                setShowContextMenu(prev => !prev);
                if (!showContextMenu) {
                    // Position in center if toggled with keyboard
                    setContextMenuPosition({
                        x: window.innerWidth / 2,
                        y: window.innerHeight / 2
                    });
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [history, historyIndex, brushSize, mode, isLoading, currentHistoryItem, showDeleteConfirmation, tabToDelete, showContextMenu, isMobile, showHistory, zoomLevel, showZoomControls, isZoomed]);

    // Add mouse wheel support for brush size or zoom depending on mode
    useEffect(() => {
        const handleWheel = (e) => {
            // Only proceed if Shift key is pressed
            if (e.shiftKey) {
                e.preventDefault();
                
                console.log('Wheel event with Shift:');
                console.log('isZoomed:', isZoomed);
                console.log('zoomDrawMode:', zoomDrawMode);
                
                // FIXED LOGIC: We need to check both isZoomed AND zoomDrawMode
                if (isZoomed && !zoomDrawMode) {
                    // In zoom mode but not in draw mode - control zoom level
                    if (e.deltaY < 0) {
                        // Scrolling up - zoom in
                        handleZoomIn();
                        console.log('Zooming in');
                    } else {
                        // Scrolling down - zoom out
                        handleZoomOut();
                        console.log('Zooming out');
                    }
                } else {
                    // Either in normal mode OR in zoom+draw mode - adjust brush size
                    if (e.deltaY < 0) {
                        // Scrolling up - increase brush size
                        increaseBrushSize();
                        console.log('Increasing brush size');
                    } else {
                        // Scrolling down - decrease brush size
                        decreaseBrushSize();
                        console.log('Decreasing brush size');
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
    }, [brushSize, isZoomed, zoomLevel, zoomDrawMode]); 

    // Function to show the brush size preview and hide it after some time
    const showBrushSizePreview = (size) => {
        setShowBrushSizeIndicator(true);
        
        // Clear any existing timeout
        if (brushIndicatorTimeoutRef.current) {
            clearTimeout(brushIndicatorTimeoutRef.current);
        }
        
        // Set a timeout to hide the indicator
        brushIndicatorTimeoutRef.current = setTimeout(() => {
            setShowBrushSizeIndicator(false);
        }, 1000); // Increase from 500ms to 1000ms for better visibility
    };
    
    const increaseBrushSize = () => {
        setBrushSize(prev => {
            const newSize = Math.min(prev + 5, 50);
            // Show the brush size indicator
            showBrushSizePreview(newSize);
            console.log('Brush size increased to:', newSize);
            return newSize;
        });
    };
    
    const decreaseBrushSize = () => {
        setBrushSize(prev => {
            const newSize = Math.max(prev - 5, 1);
            // Show the brush size indicator
            showBrushSizePreview(newSize);
            console.log('Brush size decreased to:', newSize);
            return newSize;
        });
    };
    const handleBrushSizeChange = (e) => {
        const newSize = parseInt(e.target.value);
        setBrushSize(newSize);
        showBrushSizePreview(newSize);
    };
    
    // Support for both mouse and touch events
    const startDrawing = (event) => {
        // If canvas is locked, don't allow drawing
        console.log('Start drawing debug:');
    console.log('Is zoomed:', isZoomed);
    console.log('Zoom level:', zoomLevel);
    console.log('Zoom draw mode:', zoomDrawMode);
    console.log('Pan position:', panPosition);
    console.log('showZoomControls:', showZoomControls);
        if (isCanvasLocked) {
            return;
        }
    
        // If in zoom mode but not in draw mode, don't allow drawing
        if (isZoomed && !zoomDrawMode) {
            return;
        }
        
        // Prevent event from firing multiple times
        if (isDrawing) return;
        
        // Handle both mouse and touch events
        let nativeEvent;
        
        if (event.type === 'touchstart') {
            nativeEvent = event.touches[0];
            // Prevent scrolling while drawing
            event.preventDefault();
        } else {
            nativeEvent = event;
            // Only proceed if left mouse button (button 0) is pressed
            if (nativeEvent.button !== 0) return;
        }
        
        // If in original view, don't allow drawing
        if (mode === 'original') {
            return;
        }
        
        if (!maskContextRef.current) return;
        console.log('Start drawing debug:');
        console.log('Is zoomed:', isZoomed);
        console.log('Zoom level:', zoomLevel);
        console.log('Zoom draw mode:', zoomDrawMode);
        console.log('Pan position:', panPosition);
        console.log('Mouse position:', { x: nativeEvent.clientX, y: nativeEvent.clientY });
        
        
        // Get coordinates adjusted for zoom and pan
        const { x, y } = getCanvasCoordinates(nativeEvent.clientX, nativeEvent.clientY, maskCanvasRef, zoomLevel, panPosition);
        console.log('Initial canvas coordinates:', { x, y });
        // Save current position for the drawPoint function
        lastPoint.current = { x, y };
        
        // Draw initial point
        drawPoint(maskContextRef.current, x, y, brushSize);
        hasDrawnRef.current = true;
        
        setIsDrawing(true);
    };

    const draw = (event) => {
        // Don't draw if canvas is locked
        console.log('Drawing debug:');
    console.log('Is zoomed:', isZoomed);
    console.log('Zoom level:', zoomLevel);
    console.log('Zoom draw mode:', zoomDrawMode);
    console.log('Pan position:', panPosition);
    console.log('showZoomControls:', showZoomControls);
        if (isCanvasLocked) return;
        
        // If in zoom mode but not in draw mode, don't allow drawing
        if (isZoomed && !zoomDrawMode) {
            return;
        }
        
        if (!isDrawing || !maskContextRef.current) return;
        
        // If in original view, don't allow drawing
        if (mode === 'original') return;
        
        let nativeEvent;
        
        // Handle both mouse and touch events
        if (event.type === 'touchmove') {
            nativeEvent = event.touches[0];
            // Prevent scrolling while drawing
            event.preventDefault();
        } else {
            nativeEvent = event;
        }
        console.log('Zoom drawing debug:');
        console.log('Is zoomed:', isZoomed);
        console.log('Zoom level:', zoomLevel);
        console.log('Zoom draw mode:', zoomDrawMode);
        console.log('Pan position:', panPosition);
        console.log('Mouse position:', { x: nativeEvent.clientX, y: nativeEvent.clientY });

        // Get coordinates adjusted for zoom and pan
        const { x, y } = getCanvasCoordinates(nativeEvent.clientX, nativeEvent.clientY, maskCanvasRef, zoomLevel, panPosition);
        console.log('Last point:', lastPoint.current);
        console.log('New point:', { x, y });
        // Draw line from last point to current point
        drawLine(maskContextRef.current, lastPoint.current.x, lastPoint.current.y, x, y, brushSize);
        hasDrawnRef.current = true;
        
        // Update last point
        lastPoint.current = { x, y };
    };

    const stopDrawing = async (event) => {
        // Don't process if canvas is locked
        if (isCanvasLocked) return;
        
        // If in zoom mode but not in draw mode, don't process
        if (isZoomed && !zoomDrawMode) {
            return;
        }
        
        // Always reset drawing state regardless of mode
        if (isDrawing) {
            setIsDrawing(false);
        } else {
            // If we weren't actually drawing, don't process anything
            // This prevents phantom events from triggering API calls
            return;
        }
        
        // Don't process if in original view or no mask context
        if (mode === 'original' || !maskContextRef.current) return;
        
        // If user didn't actually draw anything, don't process
        if (!hasDrawnRef.current) return;
        
        // Check if the mask actually has any content before processing
        const maskData = maskContextRef.current.getImageData(
            0, 0, 
            maskCanvasRef.current.width, 
            maskCanvasRef.current.height
        );
        
        // Check if mask is empty (no red pixels)
        let hasContent = false;
        for (let i = 0; i < maskData.data.length; i += 4) {
            if (maskData.data[i] > 0) { // If there's any red
                hasContent = true;
                break;
            }
        }
        
        // Only proceed if the mask has actual content
        if (!hasContent) return;

        // Reset the drawing flag for next time
        hasDrawnRef.current = false;

        try {
            // Back up the mask canvas state before processing
            maskBackupRef.current = backupMaskCanvas(maskCanvasRef, maskContextRef);
            
            setIsLoading(true);

            // Convert canvas to blob
            const imageBlob = await new Promise(resolve => {
                canvasRef.current.toBlob(resolve, 'image/png');
            });

            // For the backend, we need to convert the transparent red to white
            const tempCanvas = document.createElement('canvas');
            tempCanvas.width = maskCanvasRef.current.width;
            tempCanvas.height = maskCanvasRef.current.height;
            const tempCtx = tempCanvas.getContext('2d');
            
            // Draw the mask
            tempCtx.drawImage(maskCanvasRef.current, 0, 0);
            
            // Get the image data
            const imageData = tempCtx.getImageData(0, 0, tempCanvas.width, tempCanvas.height);
            const pixelData = imageData.data;
            
            // Convert red pixels to white (for the API)
            for (let i = 0; i < pixelData.length; i += 4) {
                if (pixelData[i] > 0) { // If there's any red
                    pixelData[i] = 255;     // R
                    pixelData[i + 1] = 255; // G
                    pixelData[i + 2] = 255; // B
                    pixelData[i + 3] = 255; // A
                }
            }
            
            tempCtx.putImageData(imageData, 0, 0);
            
            const maskBlob = await new Promise(resolve => {
                tempCanvas.toBlob(resolve, 'image/png');
            });

            // Create form data
            const formData = new FormData();
            formData.append('image', new File([imageBlob], 'image.png', { type: 'image/png' }));
            formData.append('mask', new File([maskBlob], 'mask.png', { type: 'image/png' }));

            // Send to backend - don't set Content-Type header manually
            // Let the browser handle the multipart/form-data boundary
            const response = await fetch('http://localhost:8000/api/inpaint', {
                method: 'POST',
                body: formData,
            });

            if (!response.ok) {
                console.error('Server returned error:', response.status);
                throw new Error('Inpainting failed');
            }

            const responseData = await response.json();

            // Create a new image from the processed result
            const img = new Image();
            img.onload = () => {
                // Draw the processed image
                contextRef.current.drawImage(img, 0, 0, canvasRef.current.width, canvasRef.current.height);

                // Create history item with the processed image
const newHistoryItem = {
    id: Date.now(),
    processedImage: `data:image/png;base64,${responseData.processed_image}`,
    isOriginal: false
};

// If we have history after the current point, remove it
if (historyIndex < history.length - 1) {
    setHistory(prev => prev.slice(0, historyIndex + 1));
}

// Add the new item and update the index
setHistory(prev => [...prev, newHistoryItem]);
setHistoryIndex(prev => prev + 1);
setCurrentHistoryItem(newHistoryItem);
setLastNonOriginalItem(newHistoryItem); // Update the last non-original item

// Update page index for pagination (show the new item)
const nonOriginalItems = [...history, newHistoryItem].filter(item => !item.isOriginal);
const newItemIndex = nonOriginalItems.length - 1;
setHistoryPageIndex(Math.floor(newItemIndex / TABS_PER_PAGE));

// Clear the mask after successful inpainting
maskContextRef.current.clearRect(0, 0, maskCanvasRef.current.width, maskCanvasRef.current.height);

// Clear the backup
maskBackupRef.current = null;
};
img.src = `data:image/png;base64,${responseData.processed_image}`;

} catch (error) {
console.error('Error during inpainting:', error);
// Restore the mask canvas if there's an error
restoreMaskCanvas(maskContextRef, maskBackupRef.current);
} finally {
setIsLoading(false);
}
};

// Start panning when mouse down on canvas container in zoom mode
const startPanning = (event) => {
// Only allow panning when zoomed in and not in draw mode
if (!isZoomed || zoomDrawMode || isDrawing) return;

// Handle both mouse and touch events
let nativeEvent;
if (event.type === 'touchstart') {
    nativeEvent = event.touches[0];
    // Prevent scrolling while panning
    event.preventDefault();
} else {
    nativeEvent = event;
    // Only proceed if left mouse button (button 0) is pressed
    if (nativeEvent.button !== 0) return;
}

setIsPanning(true);
setLastPanPos({
    x: nativeEvent.clientX,
    y: nativeEvent.clientY
});
};

// Handle panning movement
const handlePanning = (event) => {
if (!isPanning || !isZoomed) return;

// Handle both mouse and touch events
let nativeEvent;
if (event.type === 'touchmove') {
    nativeEvent = event.touches[0];
    // Prevent scrolling while panning
    event.preventDefault();
} else {
    nativeEvent = event;
}

// Calculate how much the mouse/touch has moved
const deltaX = nativeEvent.clientX - lastPanPos.x;
const deltaY = nativeEvent.clientY - lastPanPos.y;

// Update last pan position
setLastPanPos({
    x: nativeEvent.clientX,
    y: nativeEvent.clientY
});

// Calculate the canvas dimensions
const canvas = canvasRef.current;
if (!canvas) return;

const rect = canvas.getBoundingClientRect();
const zoomFactor = 1 + (zoomLevel * 0.1);

// Calculate maximum pan boundaries
// The extra space created by zooming is (zoomFactor - 1) * dimension
const maxPanX = (rect.width * (zoomFactor - 1)) / (2 * zoomFactor);
const maxPanY = (rect.height * (zoomFactor - 1)) / (2 * zoomFactor);

// Update pan position with constraints
setPanPosition(prev => {
    const newX = Math.max(-maxPanX, Math.min(maxPanX, prev.x - deltaX / zoomFactor));
    const newY = Math.max(-maxPanY, Math.min(maxPanY, prev.y - deltaY / zoomFactor));
    return { x: newX, y: newY };
});
};

// Stop panning
const stopPanning = () => {
setIsPanning(false);
};

// Zoom in function - UPDATED
const handleZoomIn = () => {
    console.log('handleZoomIn called');
    console.log('isZoomed before:', isZoomed);
    
    setZoomLevel(prev => {
        const newLevel = Math.min(prev + 1, MAX_ZOOM_LEVEL);
        if (newLevel > 0 && prev === 0) {
            // First time zooming in, show zoom controls
            setShowZoomControls(true);
        }
        return newLevel;
    });
    if (!isZoomed) {
        console.log('Setting isZoomed to true');
        setIsZoomed(true);
    }
    
    console.log('handleZoomIn completed');
};
// Zoom out function - UPDATED
const handleZoomOut = () => {
    setZoomLevel(prev => {
        const newLevel = Math.max(prev - 1, 0);
        if (newLevel === 0) {
            // Only reset pan position, but DON'T exit zoom mode
            setPanPosition({ x: 0, y: 0 });
            // REMOVE these lines:
            // setIsZoomed(false);
            // setShowZoomControls(false);
        }
        return newLevel;
    });
};


// Reset zoom function - UPDATED
const handleResetZoom = () => {
setZoomLevel(0);
setPanPosition({ x: 0, y: 0 });
setIsZoomed(false);
setShowZoomControls(false);
};

const loadImageToCanvas = (imageSrc, index) => {
const img = new Image();
img.onload = () => {
    contextRef.current.clearRect(
        0, 0,
        canvasRef.current.width,
        canvasRef.current.height
    );
    contextRef.current.drawImage(img, 0, 0);
    // Clear the mask when loading a new image
    maskContextRef.current.clearRect(
        0, 0,
        maskCanvasRef.current.width,
        maskCanvasRef.current.height
    );
    
    // Update current history item
    if (index !== undefined) {
        setHistoryIndex(index);
        setCurrentHistoryItem(history[index]);
        // If this is a non-original item, update lastNonOriginalItem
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
    
    // If we're in original view, exit it when undoing
    if (mode === 'original') {
        setMode('brush');
        maskCanvasRef.current.style.display = 'block';
    }
    
    // Update history page to show the selected tab
    const nonOriginalItems = history.filter(item => !item.isOriginal);
    const currentNonOriginalIndex = nonOriginalItems.findIndex(item => 
        item.id === history[newIndex].id);
    
    if (currentNonOriginalIndex >= 0) {
        setHistoryPageIndex(Math.floor(currentNonOriginalIndex / TABS_PER_PAGE));
    }
    
    // If this is a non-original item, update lastNonOriginalItem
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
    
    // If we're in original view, exit it when redoing
    if (mode === 'original') {
        setMode('brush');
        maskCanvasRef.current.style.display = 'block';
    }
    
    // Update history page to show the selected tab
    const nonOriginalItems = history.filter(item => !item.isOriginal);
    const currentNonOriginalIndex = nonOriginalItems.findIndex(item => 
        item.id === history[newIndex].id);
    
    if (currentNonOriginalIndex >= 0) {
        setHistoryPageIndex(Math.floor(currentNonOriginalIndex / TABS_PER_PAGE));
    }
    
    // If this is a non-original item, update lastNonOriginalItem
    if (!history[newIndex].isOriginal) {
        setLastNonOriginalItem(history[newIndex]);
    }
}
};

// Navigate to previous page of history tabs
const handlePrevHistoryPage = () => {
if (historyPageIndex > 0) {
    setHistoryPageIndex(historyPageIndex - 1);
}
};

// Navigate to next page of history tabs
const handleNextHistoryPage = () => {
const nonOriginalItems = history.filter(item => !item.isOriginal);
const totalPages = Math.ceil(nonOriginalItems.length / TABS_PER_PAGE);

if (historyPageIndex < totalPages - 1) {
    setHistoryPageIndex(historyPageIndex + 1);
}
};
    
// Handle tab deletion
const handleDeleteTab = (tabId) => {
// Only proceed if history tab is visible
if (!showHistory) {
    setShowHistory(true);
    setHistoryMinimized(false);
    return; // Don't delete on first try, just show history panel
}

setTabToDelete(tabId);
setShowDeleteConfirmation(true);
};

// Handle confirmation of deletion
const handleConfirmDelete = () => {
if (!tabToDelete) return;

// Find the tab index in history
const tabIndex = history.findIndex(item => item.id === tabToDelete);
if (tabIndex === -1 || history[tabIndex].isOriginal) {
    // Don't delete original or non-existent tabs
    setShowDeleteConfirmation(false);
    setTabToDelete(null);
    return;
}

// Create new history array without the deleted tab
const newHistory = history.filter(item => item.id !== tabToDelete);

// Adjust history index if needed
let newHistoryIndex = historyIndex;
if (tabIndex < historyIndex) {
    // If we deleted a tab before the current one, adjust index
    newHistoryIndex--;
} else if (tabIndex === historyIndex) {
    // If we deleted the current tab, go to previous tab or original
    newHistoryIndex = Math.max(0, historyIndex - 1);
}

// Update state
setHistory(newHistory);
setHistoryIndex(newHistoryIndex);
setCurrentHistoryItem(newHistory[newHistoryIndex]);

// Update lastNonOriginalItem if needed
if (tabToDelete === lastNonOriginalItem?.id) {
    // If we deleted the last non-original item, find a new one
    const newLastNonOriginal = newHistory.slice().reverse().find(item => !item.isOriginal);
    setLastNonOriginalItem(newLastNonOriginal || null);
}

// If we're in original view, stay in original view, but update canvas
if (mode === 'original') {
    loadImageToCanvas(initialImage);
} else {
    loadImageToCanvas(newHistory[newHistoryIndex].processedImage);
}

// Recalculate page index after deletion
const nonOriginalItems = newHistory.filter(item => !item.isOriginal);
const currentItemIndex = nonOriginalItems.findIndex(item => 
    item.id === newHistory[newHistoryIndex].id);

if (currentItemIndex >= 0) {
    setHistoryPageIndex(Math.floor(currentItemIndex / TABS_PER_PAGE));
} else if (nonOriginalItems.length === 0) {
    // If no non-original items left, reset to page 0
    setHistoryPageIndex(0);
} else {
    // Adjust page index if we're now on an empty page
    const totalPages = Math.ceil(nonOriginalItems.length / TABS_PER_PAGE);
    if (historyPageIndex >= totalPages) {
        setHistoryPageIndex(totalPages - 1);
    }
}

// Close confirmation dialog
setShowDeleteConfirmation(false);
setTabToDelete(null);
};

// Toggle original view - REVISED VERSION
const toggleOriginalView = () => {
if (mode === 'brush') {
    // Switching to original view mode
    setMode('original');
    maskCanvasRef.current.style.display = 'none';
    loadImageToCanvas(initialImage);
    
    // We don't change historyIndex or currentHistoryItem here
    // This way we keep track of which tab was selected when returning
    
} else {
    // Switching back to brush mode from original view
    setMode('brush');
    maskCanvasRef.current.style.display = 'block';
    
    // ALWAYS go to the most recent edit (last non-original item in history)
    const nonOriginalItems = history.filter(item => !item.isOriginal);
    
    if (nonOriginalItems.length > 0) {
        // Get the last item in the filtered array (most recent edit)
        const lastEditedItem = nonOriginalItems[nonOriginalItems.length - 1];
        const lastEditIndex = history.findIndex(item => item.id === lastEditedItem.id);
        
        // Update all relevant state
        setHistoryIndex(lastEditIndex);
        setCurrentHistoryItem(lastEditedItem);
        loadImageToCanvas(lastEditedItem.processedImage);
        
        // Update the page index to show the correct page with the last edited item
        const lastEditedItemIndex = nonOriginalItems.length - 1;
        setHistoryPageIndex(Math.floor(lastEditedItemIndex / TABS_PER_PAGE));
    } else {
        // If no edits exist, stay on original
        setMode('original');
        maskCanvasRef.current.style.display = 'none';
    }
}
};

// Handle download
const handleDownload = () => {
// Get the current canvas content
const currentCanvasState = canvasRef.current.toDataURL('image/png');

// Create timestamp for unique filename
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

// Create and trigger download
const link = document.createElement('a');
link.download = `inpainted-image-${timestamp}.png`;
link.href = currentCanvasState;
link.click();
};

useEffect(() => {
return () => {
    // Cleanup event listeners when component unmounts
    const canvas = maskCanvasRef.current;
    if (canvas) {
        canvas.removeEventListener('mousedown', startDrawing);
        canvas.removeEventListener('mousemove', draw);
        canvas.removeEventListener('mouseup', stopDrawing);
        canvas.removeEventListener('mouseleave', stopDrawing);
        canvas.removeEventListener('touchstart', startDrawing);
        canvas.removeEventListener('touchmove', draw);
        canvas.removeEventListener('touchend', stopDrawing);
        canvas.removeEventListener('touchcancel', stopDrawing);
    }
    
    // Clean up any timeouts
    if (brushIndicatorTimeoutRef.current) {
        clearTimeout(brushIndicatorTimeoutRef.current);
    }
};
}, []);

// Helper function to determine if brush controls should be disabled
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
            <h1 className="text-base font-medium text-gray-900">Inpaint-web</h1>
        </div>
        
        <div className="flex items-center gap-2">
            <button 
                className="p-1.5 rounded-full text-gray-700 hover:bg-gray-100"
                onClick={() => setShowFeedbackDialog(true)}
                title="Report a bug or provide feedback"
            >
                <MessageSquare className="w-4 h-4" />
            </button>
            {isMobile ? (
                <div className="flex items-center gap-2">
                    <button 
                        onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} 
                        className="p-1.5 rounded-full text-gray-700 hover:bg-gray-100"
                    >
                        <Menu className="w-4 h-4" />
                    </button>
                </div>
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
                                setHistoryMinimized(false); // Always show tabs when clicking the button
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
                        onClick={() => {
                            if (isZoomed) {
                                exitZoomMode(); // Exit zoom mode if already zoomed
                            } else {
                                handleZoomIn(); // Enter zoom mode if not already zoomed
                            }
                        }} 
                        className={`p-1.5 rounded-full ${isZoomed ? 'bg-gray-200' : 'hover:bg-gray-100'}`}
                        title="Toggle Zoom Controls (Z)"
                    >
                        <ZoomIn className="w-4 h-4 text-gray-700" />
                    </button>
                    <button 
                        onClick={() => setShowInstructions(!showInstructions)} 
                        className={`p-1.5 rounded-full ${showInstructions ? 'bg-gray-200' : 'hover:bg-gray-100'}`}
                        title="Show Instructions"
                    >
                        <svg className="w-4 h-4 text-gray-700" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2"/>
                            <path d="M12 7V12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                            <circle cx="12" cy="16" r="1" fill="currentColor"/>
                        </svg>
                    </button>
                </div>
            )}
        </div>
    </div>

    {/* Feedback/Bug Report Dialog */}
    {showFeedbackDialog && (
        <FeedbackDialog setShowFeedbackDialog={setShowFeedbackDialog} />
    )}

    {/* Mobile menu dropdown */}
    {isMobile && isMobileMenuOpen && (
        <MobileMenu
            toggleCanvasLock={toggleCanvasLock}
            isCanvasLocked={isCanvasLocked}
            showHistory={showHistory}
            setShowHistory={setShowHistory}
            setHistoryMinimized={setHistoryMinimized}
            showZoomControls={showZoomControls}
            setShowZoomControls={setShowZoomControls}
            showInstructions={showInstructions}
            setShowInstructions={setShowInstructions}
            handleDownload={handleDownload}
            toggleOriginalView={toggleOriginalView}
            mode={mode}
            setIsMobileMenuOpen={setIsMobileMenuOpen}
            isLoading={isLoading}
        />
    )}

    {/* Main content area with canvas */}
    <div className="flex flex-1 h-[calc(100vh-64px)]">
        {/* Canvas container */}
        <div className="flex-1 flex items-center justify-center relative p-2 md:p-4">
            <div 
                className="relative overflow-hidden" 
                style={{ border: "none", outline: "none" }}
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
                {/* Canvas wrapper with zoom/pan transformations */}
                <div 
                    className={`${isPanning ? 'pan-handle' : ''} ${isZoomed && !isPanning ? 'zoom-transition' : ''}`}
                    style={{
                        transform: isZoomed ? 
                            `scale(${1 + (zoomLevel * 0.1)}) translate(${-panPosition.x}px, ${-panPosition.y}px)` : 
                            'none',
                        transformOrigin: 'center'
                    }}
                >
                    <canvas
                        ref={canvasRef}
                        className="rounded-lg"
                        style={{ 
                            boxShadow: "none", 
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
                        onContextMenu={(e) => e.preventDefault()} // Prevent default right-click on canvas
                        style={{ 
                            cursor: isCanvasLocked ? 'not-allowed' : 
                                    (isZoomed && isPanning) ? 'grabbing' :
                                    (isZoomed && !zoomDrawMode) ? 'grab' :
                                    mode === 'brush' ? 'crosshair' : 'not-allowed', 
                            boxShadow: "none",
                            display: "block",
                            // Make sure canvas stays visible during processing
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
                
                {/* Zoom draw mode overlay - briefly show when toggling */}
                {isZoomed && zoomDrawMode && !isPanning && (
                    <div className="absolute top-2 left-1/2 transform -translate-x-1/2 bg-black bg-opacity-70 text-white px-4 py-2 rounded-lg pointer-events-none transition-opacity duration-300 fade-out">
                        <span>Draw Mode Active (Press Z to toggle pan/draw)</span>
                    </div>
                )}
                
                {/* Zoom controls */}
                {showZoomControls && (
    <React.Fragment>
        {console.log('Rendering zoom controls:')}
        {console.log('isZoomed:', isZoomed)}
        {console.log('zoomDrawMode:', zoomDrawMode)}
        {console.log('showZoomControls:', showZoomControls)}
        <ZoomControls
            zoomLevel={zoomLevel}
            MAX_ZOOM_LEVEL={MAX_ZOOM_LEVEL}
            getZoomPercentage={getZoomPercentage}
            handleZoomIn={handleZoomIn}
            handleZoomOut={handleZoomOut}
            handleResetZoom={handleResetZoom}
            isPanning={isPanning}
            zoomDrawMode={zoomDrawMode}
            setZoomDrawMode={setZoomDrawMode}
            setShowZoomControls={setShowZoomControls}
            exitZoomMode={exitZoomMode}
        />
    </React.Fragment>
)}
            </div>

           {/* Brush size indicator - show in normal mode or zoom draw mode */}
{showBrushSizeIndicator && mode === 'brush' && !isLoading && (isZoomed ? zoomDrawMode : true) && (
    <BrushSizeIndicator brushSize={brushSize} />
)}

            {/* Right-click Context Menu - only on desktop */}
            {showContextMenu && !isMobile && (
                <ContextMenu
                    contextMenuRef={contextMenuRef}
                    contextMenuPosition={contextMenuPosition}
                    isDraggingContextMenu={isDraggingContextMenu}
                    setDragOffset={setDragOffset}
                    setIsDraggingContextMenu={setIsDraggingContextMenu}
                    setShowContextMenu={setShowContextMenu}
                />
            )}

            {/* Processing overlay */}
            {isLoading && <ProcessingOverlay />}

            {/* Instructions modal */}
            {showInstructions && (
                <InstructionsModal
                    isMobile={isMobile}
                    setShowInstructions={setShowInstructions}
                />
            )}

            {/* History panel */}
            {showHistory && (
                <HistoryPanel
                    isMobile={isMobile}
                    historyMinimized={historyMinimized}
                    setHistoryMinimized={setHistoryMinimized}
                    setShowHistory={setShowHistory}
                    history={history}
                    mode={mode}
                    historyPageIndex={historyPageIndex}
                    TABS_PER_PAGE={TABS_PER_PAGE}
                    currentHistoryItem={currentHistoryItem}
                    setMode={setMode}
                    maskCanvasRef={maskCanvasRef}
                    setHistoryIndex={setHistoryIndex}
                    setCurrentHistoryItem={setCurrentHistoryItem}
                    setLastNonOriginalItem={setLastNonOriginalItem}
                    loadImageToCanvas={loadImageToCanvas}
                    initialImage={initialImage}
                    handlePrevHistoryPage={handlePrevHistoryPage}
                    handleNextHistoryPage={handleNextHistoryPage}
                    handleDeleteTab={handleDeleteTab}
                    historyContainerRef={historyContainerRef}
                />
            )}

            {/* Confirmation Dialog for Deleting Tabs */}
            {showDeleteConfirmation && (
                <DeleteConfirmationDialog
                    isMobile={isMobile}
                    setShowDeleteConfirmation={setShowDeleteConfirmation}
                    setTabToDelete={setTabToDelete}
                    handleConfirmDelete={handleConfirmDelete}
                />
            )}
        </div>
    </div>

    {/* Bottom toolbar - Responsive for mobile */}
    <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 px-1.5 md:px-3 shadow-sm">
        {/* Desktop toolbar */}
        <div className="hidden md:flex h-12 items-center justify-center gap-3">
            <button
                onClick={handleUndo}
                disabled={historyIndex <= 0 || mode === 'original' || isLoading}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs ${
                    historyIndex <= 0 || mode === 'original' || isLoading
                        ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                        : 'bg-[#abf134] text-black hover:bg-[#9ed830]'
                }`}
                title="Undo (Ctrl/Cmd+Z)"
            >
                <Undo className="w-3.5 h-3.5" />
                Undo
            </button>

            <button
    onClick={handleRedo}
    disabled={historyIndex >= history.length - 1 || mode === 'original' || isLoading}
    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs ${
        historyIndex >= history.length - 1 || mode === 'original' || isLoading
            ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
            : 'bg-[#abf134] text-black hover:bg-[#9ed830]'
    }`}
    title="Redo (Ctrl/Cmd+Y)"
>
    <Redo className="w-3.5 h-3.5" />
    Redo
</button>
<div className="flex items-center gap-1.5">
    <button
        onClick={decreaseBrushSize}
        disabled={brushSize <= 1 || isBrushDisabled()}
        className={`p-0.5 rounded ${brushSize <= 1 || isBrushDisabled() ? 'text-gray-400' : 'text-gray-700 hover:bg-gray-100'}`}
        title="Decrease Brush Size (-)"
    >
        <Minus className="w-3.5 h-3.5" />
    </button>
    <div className={`flex items-center gap-1.5 ${isBrushDisabled() ? 'opacity-50' : ''}`}>
        <span className="text-xs text-gray-700">Brush</span>
        <input
            type="range"
            min="1"
            max="50"
            value={brushSize}
            onChange={handleBrushSizeChange}
            className="w-20 h-1 bg-gray-200 rounded-lg appearance-none cursor-pointer"
            disabled={isBrushDisabled()}
        />
        <span className="text-xs text-gray-700 w-4 text-center">{brushSize}</span>
    </div>
    <button
        onClick={increaseBrushSize}
        disabled={brushSize >= 50 || isBrushDisabled()}
        className={`p-0.5 rounded ${brushSize >= 50 || isBrushDisabled() ? 'text-gray-400' : 'text-gray-700 hover:bg-gray-100'}`}
        title="Increase Brush Size (+)"
    >
        <Plus className="w-3.5 h-3.5" />
    </button>
</div>

<button
    onClick={() => {
        if (isZoomed) {
            exitZoomMode(); // Exit zoom mode if already zoomed
        } else {
            handleZoomIn(); // Enter zoom mode if not already zoomed
        }
    }}
    disabled={isLoading}
    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs ${
        isLoading ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : 
        zoomLevel > 0 ? 'bg-[#abf134] text-black' : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
    }`}
>
    <ZoomIn className="w-3.5 h-3.5" />
    {zoomLevel > 0 ? `${getZoomPercentage(zoomLevel)}%` : 'Zoom'}
</button>

<button
    onClick={toggleOriginalView}
    disabled={isLoading}
    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs ${
        isLoading ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : 
        mode === 'original'
            ? 'bg-[#abf134] text-black'
            : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
    }`}
>
    <Eye className="w-3.5 h-3.5" />
    {mode === 'original' ? 'Exit View' : 'Original'}
</button>

<button
    onClick={toggleCanvasLock}
    disabled={isLoading}
    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs ${
        isLoading ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : 
        isCanvasLocked
            ? 'bg-[#abf134] text-black'
            : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
    }`}
>
    {isCanvasLocked ? (
        <Lock className="w-3.5 h-3.5" />
    ) : (
        <Unlock className="w-3.5 h-3.5" />
    )}
    {isCanvasLocked ? 'Unlock' : 'Lock'}
</button>

<button
    onClick={handleDownload}
    disabled={isLoading}
    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs ${
        isLoading ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : 'bg-[#abf134] text-black hover:bg-[#9ed830]'
    }`}
>
    <Download className="w-3.5 h-3.5" />
    Download
</button>
</div>

{/* Mobile toolbar - simplified */}
<div className="flex md:hidden justify-between items-center h-14 overflow-x-auto">
<div className="flex items-center gap-1">
    <button
        onClick={handleUndo}
        disabled={historyIndex <= 0 || mode === 'original' || isLoading}
        className={`p-1.5 rounded-full ${
            historyIndex <= 0 || mode === 'original' || isLoading
                ? 'bg-gray-100 text-gray-400'
                : 'bg-[#abf134] text-black'
        }`}
        title="Undo"
    >
        <Undo className="w-4 h-4" />
    </button>

    <button
        onClick={handleRedo}
        disabled={historyIndex >= history.length - 1 || mode === 'original' || isLoading}
        className={`p-1.5 rounded-full ${
            historyIndex >= history.length - 1 || mode === 'original' || isLoading
                ? 'bg-gray-100 text-gray-400'
                : 'bg-[#abf134] text-black'
        }`}
        title="Redo"
    >
        <Redo className="w-4 h-4" />
    </button>
</div>

<div className="flex items-center">
    <button
        onClick={decreaseBrushSize}
        disabled={brushSize <= 1 || isBrushDisabled()}
        className={`p-1.5 ${brushSize <= 1 || isBrushDisabled() ? 'text-gray-400' : 'text-gray-700'}`}
    >
        <Minus className="w-4 h-4" />
    </button>
    <div className={`${isBrushDisabled() ? 'opacity-50' : ''}`}>
        <input
            type="range"
            min="1"
            max="50"
            value={brushSize}
            onChange={handleBrushSizeChange}
            className="w-20 h-1 bg-gray-200 rounded-lg appearance-none"
            disabled={isBrushDisabled()}
        />
    </div>
    <button
        onClick={increaseBrushSize}
        disabled={brushSize >= 50 || isBrushDisabled()}
        className={`p-1.5 ${brushSize >= 50 || isBrushDisabled() ? 'text-gray-400' : 'text-gray-700'}`}
    >
        <Plus className="w-4 h-4" />
    </button>
</div>

<div className="flex items-center gap-1">
    <button
        onClick={() => {
            if (isZoomed) {
                exitZoomMode(); // Exit zoom mode if already zoomed
            } else {
                handleZoomIn(); // Enter zoom mode if not already zoomed
            }
        }}
        disabled={isLoading}
        className={`p-1.5 rounded-full ${
            isLoading ? 'bg-gray-100 text-gray-400' : 
            zoomLevel > 0 ? 'bg-[#abf134] text-black' : 'bg-white border border-gray-200 text-gray-700'
        }`}
        title="Zoom Controls"
    >
        <ZoomIn className="w-4 h-4" />
    </button>
    
    <button
        onClick={toggleCanvasLock}
        disabled={isLoading}
        className={`p-1.5 rounded-full ${
            isLoading ? 'bg-gray-100 text-gray-400' : 
            isCanvasLocked ? 'bg-[#abf134] text-black' : 'bg-white border border-gray-200 text-gray-700'
        }`}
        title={isCanvasLocked ? 'Unlock Canvas' : 'Lock Canvas'}
    >
        {isCanvasLocked ? (
            <Lock className="w-4 h-4" />
        ) : (
            <Unlock className="w-4 h-4" />
        )}
    </button>
    
    <button
        onClick={toggleOriginalView}
        disabled={isLoading}
        className={`p-1.5 rounded-full ${
            isLoading ? 'bg-gray-100 text-gray-400' : 
            mode === 'original'
                ? 'bg-[#abf134] text-black'
                : 'bg-white border border-gray-200 text-gray-700'
        }`}
        title={mode === 'original' ? 'Exit View' : 'Original'}
    >
        <Eye className="w-4 h-4" />
    </button>
</div>
</div>
</div>
</div>
);
};

export default Editor;