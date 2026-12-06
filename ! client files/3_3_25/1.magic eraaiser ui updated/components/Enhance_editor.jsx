import React, { useState, useRef, useEffect } from 'react';
import { Download, ArrowLeft, Cog } from 'lucide-react';

const EnhanceEditor = ({ initialImage, onReset }) => {
    const [isLoading, setIsLoading] = useState(false);
    const [scale, setScale] = useState(2.0);
    const [currentImage, setCurrentImage] = useState(null);
    const [processedImage, setProcessedImage] = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
        setCurrentImage(initialImage);
    }, [initialImage]);

    const handleEnhance = async () => {
        try {
            setIsLoading(true);
            setError(null);

            // Convert base64 to blob
            const response = await fetch(currentImage);
            const blob = await response.blob();

            // Create form data
            const formData = new FormData();
            formData.append('file', blob, 'image.png');
            formData.append('scale', scale);

            // Send to backend
            const apiResponse = await fetch('http://localhost:8000/enhance/', {
                method: 'POST',
                body: formData,
            });

            if (!apiResponse.ok) {
                throw new Error('Enhancement failed');
            }

            const processedBlob = await apiResponse.blob();
            const processedUrl = URL.createObjectURL(processedBlob);
            setProcessedImage(processedUrl);

        } catch (err) {
            setError(err.message);
            console.error('Error during enhancement:', err);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-white">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-4 border-b">
                <button 
                    onClick={onReset}
                    className="flex items-center gap-2 px-4 py-2 text-gray-600 hover:bg-gray-100 rounded"
                >
                    <ArrowLeft className="w-4 h-4" />
                    Back
                </button>
                <h1 className="text-2xl font-semibold">GFPGAN Face Enhancement</h1>
                <div className="w-24"></div>
            </div>

            {/* Main Content */}
            <div className="flex h-[calc(100vh-72px)]">
                {/* Left panel - Images */}
                <div className="flex-1 p-4 overflow-auto">
                    <div className="space-y-6">
                        {/* Original Image */}
                        <div className="border rounded-lg p-4">
                            <h2 className="text-lg font-medium mb-2">Original Image</h2>
                            {currentImage && (
                                <img 
                                    src={currentImage} 
                                    alt="Original" 
                                    className="max-w-full h-auto"
                                />
                            )}
                        </div>

                        {/* Processed Image */}
                        {processedImage && (
                            <div className="border rounded-lg p-4">
                                <h2 className="text-lg font-medium mb-2">Enhanced Image</h2>
                                <img 
                                    src={processedImage} 
                                    alt="Enhanced" 
                                    className="max-w-full h-auto"
                                />
                            </div>
                        )}
                    </div>
                </div>

                {/* Right panel - Controls */}
                <div className="w-80 border-l p-4 overflow-y-auto">
                    <div className="space-y-6">
                        {/* Scale Control */}
                        <div>
                            <h2 className="text-lg font-medium mb-2">Enhancement Settings</h2>
                            <div className="space-y-4">
                                <div>
                                    <label className="text-sm font-medium">Scale Factor: {scale}x</label>
                                    <input
                                        type="range"
                                        min="1"
                                        max="4"
                                        step="0.5"
                                        value={scale}
                                        onChange={(e) => setScale(parseFloat(e.target.value))}
                                        className="w-full"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Error Display */}
                        {error && (
                            <div className="bg-red-50 text-red-500 p-3 rounded">
                                {error}
                            </div>
                        )}

                        {/* Action Buttons */}
                        <div className="space-y-2">
                            <button
                                onClick={handleEnhance}
                                disabled={isLoading || !currentImage}
                                className="w-full px-4 py-2 bg-[#abf134] text-black rounded hover:bg-[#9ed830] disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed"
                            >
                                {isLoading ? 'Processing...' : 'Enhance Image'}
                            </button>
                            
                            {processedImage && (
                                <button
                                    onClick={() => {
                                        const link = document.createElement('a');
                                        link.href = processedImage;
                                        link.download = `enhanced-${Date.now()}.png`;
                                        link.click();
                                    }}
                                    className="w-full px-4 py-2 bg-white border border-gray-200 rounded hover:bg-gray-50 flex items-center justify-center gap-2"
                                >
                                    <Download className="w-4 h-4" />
                                    Download Result
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default EnhanceEditor;