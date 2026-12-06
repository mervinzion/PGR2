import React from 'react';
import { X, ChevronLeft, ChevronRight, Lock, Unlock, Eye, Download, Undo, Redo, Plus, Minus, ZoomIn, MessageSquare, Menu, Settings } from 'lucide-react';

// Constants
export const TABS_PER_PAGE = 4;
export const MAX_ZOOM_LEVEL = 40;

// Utility Functions
export const getZoomPercentage = (zoomLevel) => {
    return 100 + (zoomLevel * 10);
};

// Canvas Drawing Functions
export const drawPoint = (ctx, x, y, brushSize) => {
    if (!ctx) return;
    
    // Use maximum opacity for the mask
    ctx.fillStyle = 'rgba(255, 0, 0, 0.3)';
    
    // Draw a filled circle
    ctx.beginPath();
    ctx.arc(x, y, brushSize, 0, Math.PI * 2);
    ctx.fill();
};

export const drawLine = (ctx, x1, y1, x2, y2, brushSize) => {
    if (!ctx) return;
    
    // Special technique to prevent overlay buildup
    // Draw only what isn't already marked
    ctx.globalCompositeOperation = 'destination-out';
    
    // Draw a line as a series of points
    const dist = Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
    const steps = Math.max(Math.floor(dist / 5), 1); // One point every ~5 pixels
    
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = x1 + (x2 - x1) * t;
        const y = y1 + (y2 - y1) * t;
        
        // Draw through the existing mask
        ctx.beginPath();
        ctx.arc(x, y, brushSize, 0, Math.PI * 2);
        ctx.fill();
    }
    
    // Switch back to normal drawing mode
    ctx.globalCompositeOperation = 'source-over';
    
    // Now draw the actual red color (will only affect the newly cleared areas)
    ctx.fillStyle = 'rgba(255, 0, 0, 0.3)';
    
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = x1 + (x2 - x1) * t;
        const y = y1 + (y2 - y1) * t;
        
        ctx.beginPath();
        ctx.arc(x, y, brushSize, 0, Math.PI * 2);
        ctx.fill();
    }
};

// Canvas manipulation functions
export const backupMaskCanvas = (maskCanvasRef, maskContextRef) => {
    if (!maskCanvasRef.current) return;
    
    return maskContextRef.current.getImageData(
        0, 0, 
        maskCanvasRef.current.width, 
        maskCanvasRef.current.height
    );
};

export const restoreMaskCanvas = (maskContextRef, backupData) => {
    if (!maskContextRef.current || !backupData) return;
    
    maskContextRef.current.putImageData(
        backupData,
        0, 0
    );
};

// Scrolling utilities
export const scrollTabIntoView = (historyContainerRef, tabId) => {
    if (!historyContainerRef.current) return;
    
    // Find the tab element by its id
    const tabElement = historyContainerRef.current.querySelector(`[data-tab-id="${tabId}"]`);
    if (!tabElement) return;
    
    const container = historyContainerRef.current;
    const containerRect = container.getBoundingClientRect();
    const tabRect = tabElement.getBoundingClientRect();
    
    // Check if tab is outside visible area (left or right)
    const isTabOutsideLeft = tabRect.left < containerRect.left;
    const isTabOutsideRight = tabRect.right > containerRect.right;
    
    if (isTabOutsideLeft || isTabOutsideRight) {
        // Calculate scroll position to center the tab
        const targetScrollLeft = isTabOutsideLeft 
            ? container.scrollLeft - (containerRect.left - tabRect.left) - (containerRect.width / 2 - tabRect.width / 2)
            : container.scrollLeft + (tabRect.right - containerRect.right) + (containerRect.width / 2 - tabRect.width / 2);
        
        // Scroll with animation
        animateScroll(container, targetScrollLeft);
    }
};

// Apple-like smooth scroll animation with spring physics
export const animateScroll = (element, targetScrollLeft) => {
    const startScrollLeft = element.scrollLeft;
    const distance = targetScrollLeft - startScrollLeft;
    const duration = 500; // ms
    const startTime = performance.now();
    
    // Animate with spring physics for that Apple-like feel
    const animate = (currentTime) => {
        const elapsedTime = currentTime - startTime;
        const progress = Math.min(elapsedTime / duration, 1);
        
        // Elastic easing function (mimics Apple's spring physics)
        // Based on cubic bezier with slight overshoot and bounce back
        const easeOutElastic = (t) => {
            const p = 0.3; // Elasticity factor
            return Math.pow(2, -10 * t) * Math.sin((t - p / 4) * (2 * Math.PI) / p) + 1;
        };
        
        const computedProgress = easeOutElastic(progress);
        element.scrollLeft = startScrollLeft + distance * computedProgress;
        
        if (progress < 1) {
            requestAnimationFrame(animate);
        }
    };
    
    requestAnimationFrame(animate);
};

// Get actual canvas coordinates accounting for zoom and pan - FIXED VERSION
export const getCanvasCoordinates = (clientX, clientY, maskCanvasRef, zoomLevel, panPosition) => {
    const canvas = maskCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    
    // Get the bounding rectangle - this INCLUDES all transformations already applied
    const rect = canvas.getBoundingClientRect();
    
    // Calculate the scale between displayed size and actual canvas size
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    
    // Calculate position within the transformed canvas element
    const displayX = clientX - rect.left;
    const displayY = clientY - rect.top;
    
    // Convert to actual canvas coordinates using the direct approach
    // Since getBoundingClientRect already includes the transform effects,
    // we just need to scale to the actual canvas dimensions
    const x = displayX * scaleX;
    const y = displayY * scaleY;
    
    return { x, y };
};

// UI Components
export const ContextMenu = ({ contextMenuRef, contextMenuPosition, isDraggingContextMenu, setDragOffset, setIsDraggingContextMenu, setShowContextMenu }) => {
    return (
        <div 
            ref={contextMenuRef}
            className={`fixed bg-white rounded-lg shadow-lg border border-gray-100 z-[65] w-64 ${isDraggingContextMenu ? 'cursor-grabbing' : ''}`}
            style={{ 
                left: `${Math.min(contextMenuPosition.x, window.innerWidth - 270)}px`, 
                top: `${Math.min(contextMenuPosition.y, window.innerHeight - 400)}px`
            }}
        >
            <div 
                className={`p-3 bg-gray-50 border-b border-gray-100 flex justify-between items-center ${isDraggingContextMenu ? 'cursor-grabbing' : 'cursor-grab'}`}
                onMouseDown={(e) => {
                    // Only handle left mouse button
                    if (e.button === 0) {
                        e.preventDefault();
                        const rect = contextMenuRef.current.getBoundingClientRect();
                        setDragOffset({
                            x: e.clientX - rect.left,
                            y: e.clientY - rect.top
                        });
                        setIsDraggingContextMenu(true);
                    }
                }}
            >
                <h3 className="text-sm font-medium text-gray-700">Keyboard Shortcuts</h3>
                <button 
                    onClick={() => setShowContextMenu(false)} 
                    className="text-gray-500 hover:text-gray-700"
                >
                    <X className="h-4 w-4" />
                </button>
            </div>
            <div className="p-3 max-h-96 overflow-y-auto">
            <div className="grid grid-cols-2 gap-2 text-sm">
                    <div className="text-gray-600">Undo</div>
                    <div className="font-medium">Ctrl/Cmd + Z</div>
                    <div className="text-gray-600">Redo</div>
                    <div className="font-medium">Ctrl/Cmd + Y or Ctrl/Cmd + Shift + Z</div>
                    <div className="text-gray-600">Toggle History</div>
                    <div className="font-medium">H</div>
                    <div className="text-gray-600">Toggle Canvas Lock</div>
                    <div className="font-medium">L</div>
                    <div className="text-gray-600">Toggle Original View</div>
                    <div className="font-medium">O</div>
                    <div className="text-gray-600">Toggle Instructions</div>
                    <div className="font-medium">I</div>
                    <div className="text-gray-600">Toggle Zoom Controls</div>
                    <div className="font-medium">Z</div>
                    <div className="text-gray-600">Toggle Shortcuts</div>
                    <div className="font-medium">S or Right-click</div>
                    <div className="text-gray-600">Download Image</div>
                    <div className="font-medium">D</div>
                    <div className="text-gray-600">Increase Brush Size</div>
                    <div className="font-medium">Shift + + or Shift + Scroll Up</div>
                    <div className="text-gray-600">Decrease Brush Size</div>
                    <div className="font-medium">Shift + - or Shift + Scroll Down</div>
                    <div className="text-gray-600">Zoom In (in zoom mode)</div>
                    <div className="font-medium">Shift + Scroll Up</div>
                    <div className="text-gray-600">Zoom Out (in zoom mode)</div>
                    <div className="font-medium">Shift + Scroll Down</div>
                    <div className="text-gray-600">Previous Image</div>
                    <div className="font-medium">Left Arrow</div>
                    <div className="text-gray-600">Next Image</div>
                    <div className="font-medium">Right Arrow</div>
                    <div className="text-gray-600">Next History Tab</div>
                    <div className="font-medium">T</div>
                    <div className="text-gray-600">Previous History Tab</div>
                    <div className="font-medium">Shift + T</div>
                    <div className="text-gray-600">Delete Current Tab</div>
                    <div className="font-medium">X</div>
                </div>
            </div>
        </div>
    );
};

export const InstructionsModal = ({ isMobile, setShowInstructions }) => {
    return (
        <div className={`fixed ${isMobile ? 'inset-4 z-50' : 'top-3 right-3 w-64'} bg-white rounded-md shadow-md overflow-hidden border border-gray-100 transition-all duration-200 fade-in z-[60]`}>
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
                        <li>The painted areas (in red) will be regenerated by AI</li>
                        <li>Adjust brush size as needed using the slider or shortcuts</li>
                        <li>Use the zoom controls (Z key) to zoom in on details</li>
                        <li>When zoomed in, drag the canvas to pan around</li>
                        <li>Use the history panel to go back to previous states</li>
                        <li>Toggle between original and edited views</li>
                        <li>Press L to lock/unlock canvas to prevent accidental drawing</li>
                    </ol>
                </div>
                
                <div className="mb-3">
                    <h4 className="text-xs font-medium text-gray-700 mb-1.5">Troubleshooting:</h4>
                    <ul className="list-disc ml-4 space-y-0.5 text-xs text-gray-600">
                        <li><span className="font-medium">Brush not working?</span> Check if:</li>
                        <li className="ml-3">- Canvas is locked (unlock with L key)</li>
                        <li className="ml-3">- You're in Original View mode (press O to exit)</li>
                        <li className="ml-3">- You're in pan mode while zoomed (click outside canvas)</li>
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
                            <div className="text-gray-600">Download</div>
                            <div className="font-medium">D</div>
                            <div className="text-gray-600">Brush Size +</div>
                            <div className="font-medium">Shift + +</div>
                            <div className="text-gray-600">Brush Size -</div>
                            <div className="font-medium">Shift + -</div>
                            <div className="text-gray-600">Zoom In (in zoom mode)</div>
                            <div className="font-medium">Shift + Scroll Up</div>
                            <div className="text-gray-600">Zoom Out (in zoom mode)</div>
                            <div className="font-medium">Shift + Scroll Down</div>
                            <div className="text-gray-600">Previous Image</div>
                            <div className="font-medium">Left Arrow</div>
                            <div className="text-gray-600">Next Image</div>
                            <div className="font-medium">Right Arrow</div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export const FeedbackDialog = ({ setShowFeedbackDialog }) => {
    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 fade-in">
            <div className="bg-white rounded-md shadow-md p-4 md:p-5 max-w-md w-full mx-4 space-y-3 slide-up">
            <div className="flex justify-between items-center">
                    <h3 className="text-lg font-medium text-gray-900">Provide Feedback</h3>
                    <button 
                        onClick={() => setShowFeedbackDialog(false)} 
                        className="text-gray-500 hover:text-gray-700 focus:outline-none"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>
                
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Feedback Type
                        </label>
                        <select 
                            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                            <option value="bug">Report a Bug</option>
                            <option value="feature">Suggest a Feature</option>
                            <option value="other">Other Feedback</option>
                        </select>
                    </div>
                    
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Description
                        </label>
                        <textarea 
                            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                            rows={4}
                            placeholder="Please describe your feedback in detail..."
                        ></textarea>
                    </div>
                    
                    <div className="flex justify-end space-x-2">
                        <button
                            onClick={() => setShowFeedbackDialog(false)}
                            className="px-4 py-2 text-sm border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={() => {
                                alert("Thank you for your feedback! This feature will be fully implemented soon.");
                                setShowFeedbackDialog(false);
                            }}
                            className="px-4 py-2 text-sm bg-[#abf134] rounded-md text-black hover:bg-[#9ed830]"
                        >
                            Submit
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export const DeleteConfirmationDialog = ({ isMobile, setShowDeleteConfirmation, setTabToDelete, handleConfirmDelete }) => {
    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 fade-in">
            <div className="bg-white rounded-md shadow-md p-4 md:p-5 max-w-xs w-full mx-4 space-y-3 slide-up">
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
    );
};

export const ZoomControls = ({ zoomLevel, MAX_ZOOM_LEVEL, getZoomPercentage, handleZoomIn, handleZoomOut, handleResetZoom, isPanning, setShowZoomControls, exitZoomMode }) => {
    return (
        <div className="zoom-controls" style={{ zIndex: 40 }}>
               <div className="p-2 border-b border-gray-100 flex justify-between items-center">
                <span className="text-xs font-medium text-gray-700">
                    Zoom: {getZoomPercentage(zoomLevel)}%
                </span>
                <button
                    onClick={exitZoomMode} // This now explicitly exits zoom mode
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
                <button
                    onClick={exitZoomMode}
                    className="flex items-center justify-center p-1.5 rounded text-xs bg-red-100 text-red-700 hover:bg-red-200 mt-1"
                >
                    Exit Zoom Mode
                </button>
            </div>
            {zoomLevel > 0 && (
                <div className="p-2 pt-0 text-xs text-gray-500">
                    {isPanning ? 
                        'Release to exit pan mode' : 
                        'Drag canvas to pan'}
                </div>
            )}
            <div className="p-2 pt-0 text-xs text-gray-500">
                Shift+Scroll to adjust zoom level
            </div>
        </div>
    );
};

export const HistoryPanel = ({ 
    isMobile, 
    historyMinimized, 
    setHistoryMinimized, 
    setShowHistory, 
    history, 
    mode, 
    historyPageIndex, 
    TABS_PER_PAGE, 
    currentHistoryItem,
    setMode,
    maskCanvasRef,
    setHistoryIndex,
    setCurrentHistoryItem,
    setLastNonOriginalItem,
    loadImageToCanvas,
    initialImage,
    handlePrevHistoryPage,
    handleNextHistoryPage,
    handleDeleteTab,
    historyContainerRef
}) => {
    return (
        <div className={`${isMobile ? 'fixed inset-4 z-50' : 'absolute top-3 left-3 w-64'} bg-white rounded-md shadow-md overflow-hidden border border-gray-100 transition-all duration-200 fade-in z-[55]`}> <div className="flex justify-between items-center p-1.5 bg-gray-50 border-b border-gray-100">
                <h3 className="text-xs font-medium text-gray-700">Edit History</h3>
                <div className="flex items-center">
                    <button 
                        onClick={() => setHistoryMinimized(!historyMinimized)} 
                        className="text-gray-500 hover:text-gray-700 p-1"
                        title={historyMinimized ? "Show Tabs" : "Hide Tabs"}
                    >
                        {historyMinimized ? (
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                            </svg>
                        ) : (
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                            </svg>
                        )}
                    </button>
                    <button 
                        onClick={() => setShowHistory(false)} 
                        className="text-gray-500 hover:text-gray-700 p-1 ml-0.5"
                        title="Close"
                    >
                        <X className="h-3.5 w-3.5" />
                    </button>
                </div>
            </div>
            
            <div className={`${historyMinimized ? 'hidden' : 'block'} p-1.5 ${isMobile ? 'max-h-[60vh]' : 'max-h-60'} overflow-y-auto fade-in`}>
                {/* Original tab is always visible and doesn't count in pagination */}
                <div className="flex items-center justify-between mb-2">
                    <div 
                        key="original"
                        data-tab-id="original"
                        className={`relative cursor-pointer rounded overflow-hidden ${
                            mode === 'original' ? 'ring-2 ring-[#abf134] shadow-md' : 'hover:brightness-90'
                        }`}
                        onClick={() => {
                            // Remember the current tab if it's not the original
                            if (currentHistoryItem && !currentHistoryItem.isOriginal) {
                                setLastNonOriginalItem(currentHistoryItem);
                            }
                            
                            // Switch to original view
                            setMode('original');
                            maskCanvasRef.current.style.display = 'none';
                            loadImageToCanvas(initialImage);
                            
                            // Close on mobile after selection
                            if (isMobile) {
                                setShowHistory(false);
                            }
                        }}
                    >
                        <img
                            src={initialImage}
                            alt="Original"
                            className="object-cover rounded w-16 h-12"
                        />
                        <div className="absolute bottom-0 left-0 right-0 bg-black bg-opacity-50 text-white text-xs text-center py-0.5">
                            Original
                        </div>
                    </div>
                    
                    {/* Pagination controls */}
                    <div className="flex items-center gap-1">
                        <button
                            className={`p-1 rounded ${historyPageIndex === 0 ? 'text-gray-300' : 'text-gray-600 hover:bg-gray-100'}`}
                            onClick={handlePrevHistoryPage}
                            disabled={historyPageIndex === 0}
                            title="Previous page"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        
                        <div className="text-xs text-gray-500">
                            {historyPageIndex + 1} / {Math.max(1, Math.ceil(history.filter(item => !item.isOriginal).length / TABS_PER_PAGE))}
                        </div>
                        
                        <button
                            className={`p-1 rounded ${
                                historyPageIndex >= Math.ceil(history.filter(item => !item.isOriginal).length / TABS_PER_PAGE) - 1
                                ? 'text-gray-300'
                                : 'text-gray-600 hover:bg-gray-100'
                            }`}
                            onClick={handleNextHistoryPage}
                            disabled={historyPageIndex >= Math.ceil(history.filter(item => !item.isOriginal).length / TABS_PER_PAGE) - 1}
                            title="Next page"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
                </div>
                
                {/* Paginated history tabs container */}
                <div className="flex flex-wrap gap-1.5 overflow-hidden pb-1" ref={historyContainerRef}>
                    {history
                        .filter(item => !item.isOriginal) // Filter out the original item
                        .slice(historyPageIndex * TABS_PER_PAGE, (historyPageIndex + 1) * TABS_PER_PAGE) // Take only the current page items
                        .map((item) => {
                            const actualIndex = history.findIndex(h => h.id === item.id);
                            return (
                                <div
                                    key={item.id}
                                    data-tab-id={item.id}
                                    className={`relative cursor-pointer rounded overflow-hidden group ${
                                        (currentHistoryItem && currentHistoryItem.id === item.id && mode !== 'original')
                                            ? 'ring-3 ring-[#abf134] shadow-md z-20' // Enhanced glow effect, higher z-index
                                            : 'hover:brightness-90'
                                    }`}
                                    onClick={() => {
                                        if (mode === 'original') {
                                            // If in original mode and clicking a non-original item,
                                            // exit original mode first and update current item
                                            setMode('brush');
                                            maskCanvasRef.current.style.display = 'block';
                                        }
                                        setHistoryIndex(actualIndex);
                                        setCurrentHistoryItem(history[actualIndex]);
                                        setLastNonOriginalItem(history[actualIndex]); // Update the last non-original item
                                        loadImageToCanvas(item.processedImage);
                                        
                                        // Close on mobile after selection
                                        if (isMobile) {
                                            setShowHistory(false);
                                        }
                                    }}
                                >
                                    <img
                                        src={item.processedImage}
                                        alt={`Edit ${actualIndex}`}
                                        className={`object-cover rounded ${
                                            (currentHistoryItem && currentHistoryItem.id === item.id && mode !== 'original')
                                                ? 'w-24 h-20 shadow-md transform scale-105 z-10' // Larger size for selected tab
                                                : 'w-20 h-16' // Normal size for unselected tabs
                                        }`}
                                    />
                                    
                                    {/* Add glowing border for selected item - visible in both normal and hover states */}
                                    {(currentHistoryItem && currentHistoryItem.id === item.id && mode !== 'original') && (
                                        <div className="absolute inset-0 border-3 border-[#abf134] rounded pointer-events-none"></div>
                                    )}
                                    
                                    {/* Close button - show on non-original items when hovered */}
                                    <button
                                        className="absolute top-0 right-0 bg-black bg-opacity-60 text-white p-0.5 rounded-bl opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer z-10"
                                        onClick={(e) => {
                                            e.stopPropagation(); // Prevent triggering the parent click
                                            handleDeleteTab(item.id);
                                        }}
                                        title="Delete tab"
                                        style={{cursor: 'pointer'}}
                                    >
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-2.5 w-2.5" viewBox="0 0 20 20" fill="currentColor">
                                            <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                                        </svg>
                                    </button>
                                    
                                    <div className="absolute top-0 left-0 bg-black bg-opacity-40 text-white text-xs px-1 rounded-br">
                                        {actualIndex}
                                    </div>
                                </div>
                            );
                        })}
                </div>
                
                {/* Show message when no history items */}
                {history.filter(item => !item.isOriginal).length === 0 && (
                    <div className="text-center py-4 text-xs text-gray-500">
                        No edits yet. Paint an area to generate a new version.
                    </div>
                )}
            </div>
        </div>
    );
};

export const MobileMenu = ({ 
    toggleCanvasLock, 
    isCanvasLocked, 
    showHistory, 
    setShowHistory, 
    setHistoryMinimized, 
    showZoomControls, 
    setShowZoomControls, 
    showInstructions, 
    setShowInstructions, 
    handleDownload, 
    toggleOriginalView, 
    mode, 
    setIsMobileMenuOpen, 
    isLoading 
}) => {
    return (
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
                            setHistoryMinimized(false); // Always show tabs when clicking from mobile menu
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
            </div>
        </div>
    );
};

export const BrushSizeIndicator = ({ brushSize }) => {
    return (
        <div className="fixed top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 z-50 pointer-events-none fade-in">
            <div className="flex flex-col items-center">
                {/* Circle representing brush size */}
                <div 
                    className="rounded-full bg-red-500 bg-opacity-50 border-2 border-white shadow-lg mb-2"
                    style={{ 
                        width: `${brushSize * 2}px`, 
                        height: `${brushSize * 2}px`,
                    }}
                ></div>
                {/* Size text */}
                <div className="bg-black bg-opacity-80 text-white px-4 py-2 rounded-lg text-sm font-medium">
                    Brush Size: {brushSize}
                </div>
            </div>
        </div>
    );
};

export const ProcessingOverlay = () => {
    return (
        <div className="fixed top-0 left-0 right-0 bottom-0 flex items-center justify-center z-50 pointer-events-auto fade-in" style={{ background: 'none' }}>
            <div className="bg-white rounded-lg px-6 py-3 shadow-lg flex items-center gap-3 slide-up">
                <svg className="animate-spin h-5 w-5 text-gray-800" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <span className="text-gray-800 font-medium">Processing...</span>
            </div>
        </div>
    );
};

// Create custom CSS styles
export const createCustomStyles = () => {
    const style = document.createElement('style');
    style.textContent = `
        .hide-scrollbar {
            scrollbar-width: none; /* Firefox */
            -ms-overflow-style: none; /* IE and Edge */
        }
        .hide-scrollbar::-webkit-scrollbar {
            display: none; /* Chrome, Safari, Opera */
        }
        
        /* Add styles for the zoom controls */
        .zoom-controls {
            position: absolute;
            bottom: 20px;
            right: 20px;
            background: white;
            border-radius: 8px;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
            z-index: 40;
            display: flex;
            flex-direction: column;
            padding: 4px;
            user-select: none;
        }
        
            /* Add styles for the pan handle indicator */
        .pan-handle {
            cursor: grab;
        }
        .pan-handle:active {
            cursor: grabbing;
        }
        
        /* Add transition for smooth zooming */
        .zoom-transition {
            transition: transform 0.2s ease-out;
        }
    `;
    return style;
};