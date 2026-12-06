import React from 'react';
import { Download, CheckCircle, Share2, X, ArrowLeft, ArrowRight, ChevronLeft, ZoomIn } from 'lucide-react';

// Event Handlers and Helper Functions
export const isBrushDisabled = (mode, isLoading, isCanvasLocked, isZoomed, zoomDrawMode) => {
  return mode === 'original' || isLoading || isCanvasLocked || (isZoomed && !zoomDrawMode);
};

export const loadImageToCanvas = (imageSrc, contextRef, canvasRef, maskContextRef, index, setHistoryIndex, setCurrentHistoryItem, history, setLastNonOriginalItem) => {
  const img = new Image();
  img.onload = () => {
    contextRef.current.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    contextRef.current.drawImage(img, 0, 0);
    maskContextRef.current?.clearRect(0, 0, maskCanvasRef.current.width, maskCanvasRef.current.height);
    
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

export const handleBulkDownload = (processedImages, setShowBulkDownloadConfirmation, setIsLoading) => {
  if (processedImages.length === 0) return;
  setShowBulkDownloadConfirmation(false);
  
  const downloadZip = async () => {
    try {
      setIsLoading(true);
      processedImages.forEach((img, index) => {
        const link = document.createElement('a');
        link.download = `processed-image-${index}.png`;
        link.href = img.processedImage;
        link.click();
        setTimeout(() => {}, 200);
      });
    } catch (error) {
      console.error('Error creating zip file:', error);
    } finally {
      setIsLoading(false);
    }
  };
  
  downloadZip();
};

export const handleApproveImage = (
  pendingImages, isLoading, currentHistoryItem, currentImageIndex,
  setProcessedImages, setPendingImages, setCurrentImageIndex, setHistory, 
  setCurrentHistoryItem, setHistoryIndex, mode, setMode, maskCanvasRef
) => {
  if (pendingImages.length === 0 || isLoading) return;
  
  const currentProcessedImage = currentHistoryItem && !currentHistoryItem.isOriginal 
    ? currentHistoryItem.processedImage 
    : pendingImages[currentImageIndex];
    
  setProcessedImages(prev => [...prev, {
    originalImage: pendingImages[currentImageIndex],
    processedImage: currentProcessedImage,
    timestamp: Date.now()
  }]);
  
  const newPendingImages = [...pendingImages];
  newPendingImages.splice(currentImageIndex, 1);
  setPendingImages(newPendingImages);
  
  if (currentImageIndex >= newPendingImages.length) {
    setCurrentImageIndex(Math.max(0, newPendingImages.length - 1));
  }
  
  if (newPendingImages.length > 0) {
    const initialHistoryItem = {
      id: 'original',
      processedImage: newPendingImages[Math.min(currentImageIndex, newPendingImages.length - 1)],
      isOriginal: true
    };
    setHistory([initialHistoryItem]);
    setCurrentHistoryItem(initialHistoryItem);
    setHistoryIndex(0);
    
    if (mode === 'original') {
      setMode('brush');
      if (maskCanvasRef.current) {
        maskCanvasRef.current.style.display = 'block';
      }
    }
  }
};

export const navigateImages = (
  direction, pendingImages, currentImageIndex, setCurrentImageIndex,
  setHistory, setCurrentHistoryItem, setHistoryIndex, mode, setMode, maskCanvasRef
) => {
  if (pendingImages.length <= 1) return;
  
  let newIndex;
  if (direction === 'next') {
    newIndex = (currentImageIndex + 1) % pendingImages.length;
  } else {
    newIndex = (currentImageIndex - 1 + pendingImages.length) % pendingImages.length;
  }
  
  setCurrentImageIndex(newIndex);
  
  const initialHistoryItem = {
    id: 'original',
    processedImage: pendingImages[newIndex],
    isOriginal: true
  };
  setHistory([initialHistoryItem]);
  setCurrentHistoryItem(initialHistoryItem);
  setHistoryIndex(0);
  
  if (mode === 'original') {
    setMode('brush');
    if (maskCanvasRef.current) {
      maskCanvasRef.current.style.display = 'block';
    }
  }
};

export const toggleOriginalView = (
  mode, setMode, maskCanvasRef, pendingImages, currentImageIndex,
  loadImageToCanvas, history, setHistoryIndex, setCurrentHistoryItem, setHistoryPageIndex
) => {
  if (mode === 'brush') {
    setMode('original');
    maskCanvasRef.current.style.display = 'none';
    loadImageToCanvas(pendingImages[currentImageIndex]);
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
      setHistoryPageIndex(Math.floor(lastEditedItemIndex / TABS_PER_PAGE));
    } else {
      setMode('original');
      maskCanvasRef.current.style.display = 'none';
    }
  }
};

// Zoom and Pan Functions
export const exitZoomMode = (setZoomLevel, setPanPosition, setIsZoomed, setZoomDrawMode, setShowZoomControls) => {
  setZoomLevel(0);
  setPanPosition({ x: 0, y: 0 });
  setIsZoomed(false);
  setZoomDrawMode(false);
  setShowZoomControls(false);
};

export const startPanning = (event, isZoomed, zoomDrawMode, isDrawing, setIsPanning, setLastPanPos) => {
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

export const handlePanning = (event, isPanning, isZoomed, lastPanPos, setLastPanPos, canvasRef, zoomLevel, setPanPosition) => {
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

export const stopPanning = (setIsPanning) => {
  setIsPanning(false);
};

export const handleZoomIn = (setZoomLevel, MAX_ZOOM_LEVEL, isZoomed, setIsZoomed, setShowZoomControls) => {
  setZoomLevel(prev => {
    const newLevel = Math.min(prev + 1, MAX_ZOOM_LEVEL);
    if (newLevel > 0 && prev === 0) {
      setShowZoomControls(true);
    }
    return newLevel;
  });
  if (!isZoomed) {
    setIsZoomed(true);
  }
};

export const handleZoomOut = (setZoomLevel, setPanPosition) => {
  setZoomLevel(prev => {
    const newLevel = Math.max(prev - 1, 0);
    if (newLevel === 0) {
      setPanPosition({ x: 0, y: 0 });
    }
    return newLevel;
  });
};

export const handleResetZoom = (setZoomLevel, setPanPosition) => {
  setZoomLevel(0);
  setPanPosition({ x: 0, y: 0 });
};

export const fitImageToScreen = (setPanelsHidden, setZoomLevel, setPanPosition, setIsZoomed, setZoomDrawMode, pendingImages, currentImageIndex, contextRef, canvasRef, maskContextRef, setHistoryIndex, setCurrentHistoryItem, history, setLastNonOriginalItem) => {
  setPanelsHidden(prev => !prev);
  setZoomLevel(0);
  setPanPosition({ x: 0, y: 0 });
  setIsZoomed(false);
  setZoomDrawMode(false);
  
  const currentImg = pendingImages[currentImageIndex];
  loadImageToCanvas(
    currentImg, contextRef, canvasRef, maskContextRef, undefined,
    setHistoryIndex, setCurrentHistoryItem, history, setLastNonOriginalItem
  );
};

// Download-related Functions
export const handleDownload = (setShowDownloadDialog) => {
  setShowDownloadDialog(true);
};

export const downloadCurrentImage = (canvasRef, setShowDownloadDialog) => {
  const currentCanvasState = canvasRef.current.toDataURL('image/png');
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const link = document.createElement('a');
  link.download = `inpainted-image-${timestamp}.png`;
  link.href = currentCanvasState;
  link.click();
  setShowDownloadDialog(false);
};

export const downloadAllImages = (processedImages, setShowDownloadDialog, setIsLoading) => {
  if (processedImages.length === 0) {
    alert('No processed images to download');
    setShowDownloadDialog(false);
    return;
  }
  
  handleBulkDownload(processedImages, setShowDownloadDialog, setIsLoading);
};

// UI Components
export const BulkDownloadConfirmation = ({ processedImages, setShowBulkDownloadConfirmation, handleBulkDownload }) => {
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 fade-in">
      <div className="bg-white rounded-md shadow-lg p-5 max-w-md w-full mx-4 space-y-4">
        <h3 className="text-lg font-medium text-gray-900">Bulk Download</h3>
        <p className="text-gray-600">Download all {processedImages.length} processed images?</p>
        <div className="flex justify-end space-x-3 pt-2">
          <button onClick={() => setShowBulkDownloadConfirmation(false)} className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200">Cancel</button>
          <button onClick={handleBulkDownload} className="px-4 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600">Download All</button>
        </div>
      </div>
    </div>
  );
};

export const ImageItem = ({ 
  image, index, type, isSelected, currentImageIndex, setCurrentImageIndex, 
  pendingImages, setHistory, setCurrentHistoryItem, setHistoryIndex, 
  mode, setMode, maskCanvasRef, handleRecoverImage
}) => {
  const isProcessed = type === 'processed';
  const imageSource = isProcessed ? image.processedImage : image;
  
  return (
    <div key={isProcessed ? image.timestamp : index}
      className={`relative cursor-pointer rounded-md overflow-hidden mb-3 transition-all duration-200 shadow-sm ${
        isSelected ? 'ring-2 ring-blue-500 shadow-md' : 'hover:brightness-95'
      } group`}
      onClick={() => {
        if (!isProcessed) {
          setCurrentImageIndex(index);
          const initialHistoryItem = {
            id: 'original',
            processedImage: pendingImages[index],
            isOriginal: true
          };
          setHistory([initialHistoryItem]);
          setCurrentHistoryItem(initialHistoryItem);
          setHistoryIndex(0);
          
          if (mode === 'original') {
            setMode('brush');
            if (maskCanvasRef.current) {
              maskCanvasRef.current.style.display = 'block';
            }
          }
        }
      }}>
      <img src={imageSource} alt={isProcessed ? "Processed Image" : "Pending Image"} className="object-cover rounded-md w-full h-24" />
      
      {isSelected && (
        <div className="absolute top-2 right-2 bg-blue-500 text-white text-xs px-1.5 py-0.5 rounded-sm">Current</div>
      )}
      
      {!isProcessed && (
        <div className="absolute bottom-2 right-2 bg-black bg-opacity-70 text-white text-xs px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity">#{index + 1}</div>
      )}

      {/* Add delete/recover button for processed images */}
      {isProcessed && handleRecoverImage && (
        <button
          onClick={(e) => {
            e.stopPropagation(); // Prevent triggering parent click
            handleRecoverImage(index);
          }}
          className="absolute top-2 right-2 bg-red-500 bg-opacity-70 text-white p-1 rounded-full opacity-0 hover:opacity-100 group-hover:opacity-70 transition-opacity"
          title="Move back to editing queue">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
          </svg>
        </button>
      )}
    </div>
  );
};

export const DownloadDialog = ({ showDownloadDialog, setShowDownloadDialog, canvasRef, processedImages, setIsLoading }) => {
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 fade-in">
      <div className="bg-white rounded-md shadow-lg p-5 max-w-md w-full mx-4 space-y-4">
        <h3 className="text-lg font-medium text-gray-900">Download Options</h3>
        <div className="space-y-4">
          <button onClick={() => downloadCurrentImage(canvasRef, setShowDownloadDialog)}
            className="w-full px-4 py-3 bg-blue-500 text-white rounded-md hover:bg-blue-600 flex items-center justify-center gap-2">
            <Download className="h-5 w-5" />Download Current Image
          </button>
          
          <button onClick={() => downloadAllImages(processedImages, setShowDownloadDialog, setIsLoading)}
            disabled={processedImages.length === 0}
            className={`w-full px-4 py-3 rounded-md flex items-center justify-center gap-2 ${
              processedImages.length === 0 ? 'bg-gray-200 text-gray-500 cursor-not-allowed' : 'bg-green-500 text-white hover:bg-green-600'
            }`}>
            <Download className="h-5 w-5" />Download All Processed Images ({processedImages.length})
          </button>
        </div>
        <div className="flex justify-end">
          <button onClick={() => setShowDownloadDialog(false)} className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200">Cancel</button>
        </div>
      </div>
    </div>
  );
};