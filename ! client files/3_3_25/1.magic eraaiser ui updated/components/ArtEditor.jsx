import React, { useState, useEffect } from 'react';
import { Download, ArrowLeft } from 'lucide-react';

const ArtEditor = ({ initialImage, onReset }) => {
    const [isLoading, setIsLoading] = useState(false);
    const [currentImage, setCurrentImage] = useState(null);
    const [processedImage, setProcessedImage] = useState(null);
    const [error, setError] = useState(null);
    const [selectedStyle, setSelectedStyle] = useState('Line Art');
    const [styleParams, setStyleParams] = useState({
        // Line Art params
        blur: 5,
        edges_low: 50,
        edges_high: 150,
        // Cartoon params
        num_colors: 8,
        // Oil Painting params
        radius: 4,
        levels: 8
    });

    useEffect(() => {
        setCurrentImage(initialImage);
    }, [initialImage]);

    const handleStyleChange = async () => {
        try {
            setIsLoading(true);
            setError(null);

            // Convert base64 to blob
            const response = await fetch(currentImage);
            const blob = await response.blob();

            // Create form data
            const formData = new FormData();
            formData.append('file', blob, 'image.png');
            formData.append('style', selectedStyle);
            
            // Add style-specific parameters
            const params = {};
            if (selectedStyle === 'Line Art') {
                params.blur = styleParams.blur;
                params.edges_low = styleParams.edges_low;
                params.edges_high = styleParams.edges_high;
            } else if (selectedStyle === 'Cartoon') {
                params.num_colors = styleParams.num_colors;
            } else if (selectedStyle === 'Oil Painting') {
                params.radius = styleParams.radius;
                params.levels = styleParams.levels;
            }
            formData.append('params', JSON.stringify(params));

            // Send to backend
            const apiResponse = await fetch('http://localhost:8000/process-image/', {
                method: 'POST',
                body: formData,
            });

            if (!apiResponse.ok) {
                const errorData = await apiResponse.json();
                throw new Error(errorData.detail || 'Style processing failed');
            }

            const processedBlob = await apiResponse.blob();
            if (!processedBlob.size) {
                throw new Error('Received empty response from server');
            }
            
            const processedUrl = URL.createObjectURL(processedBlob);
            setProcessedImage(processedUrl);

        } catch (err) {
            setError(err.message);
            console.error('Error during style processing:', err);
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
                <h1 className="text-2xl font-semibold">Art Style Transfer</h1>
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
                                <h2 className="text-lg font-medium mb-2">Styled Image</h2>
                                <img 
                                    src={processedImage} 
                                    alt="Styled" 
                                    className="max-w-full h-auto"
                                />
                            </div>
                        )}
                    </div>
                </div>

                {/* Right panel - Controls */}
                <div className="w-80 border-l p-4 overflow-y-auto">
                    <div className="space-y-6">
                        {/* Style Selection */}
                        <div>
                            <h2 className="text-lg font-medium mb-2">Select Style</h2>
                            <select
                                value={selectedStyle}
                                onChange={(e) => setSelectedStyle(e.target.value)}
                                className="w-full p-2 border rounded"
                            >
                                <option value="Line Art">Line Art</option>
                                <option value="Cartoon">Cartoon</option>
                                <option value="Comic">Comic</option>
                                <option value="Watercolor">Watercolor</option>
                                <option value="Oil Painting">Oil Painting</option>
                                <option value="Vintage">Vintage</option>
                                <option value="Detailed Sketch">Detailed Sketch</option>
                                <option value="Neon">Neon</option>
                            </select>
                        </div>

        {/* Style Controls */}
                        <div>
                            <h2 className="text-lg font-medium mb-4">Style Controls</h2>
                            {selectedStyle === "Line Art" && (
                                <div className="space-y-4">
                                    <div>
                                        <label className="text-sm font-medium">Blur Amount</label>
                                        <input
                                            type="range"
                                            min="1"
                                            max="11"
                                            step="2"
                                            defaultValue="5"
                                            onChange={(e) => setStyleParams(prev => ({
                                                ...prev,
                                                blur: parseInt(e.target.value)
                                            }))}
                                            className="w-full"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-sm font-medium">Edge Detection (Low)</label>
                                        <input
                                            type="range"
                                            min="0"
                                            max="100"
                                            defaultValue="50"
                                            onChange={(e) => setStyleParams(prev => ({
                                                ...prev,
                                                edges_low: parseInt(e.target.value)
                                            }))}
                                            className="w-full"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-sm font-medium">Edge Detection (High)</label>
                                        <input
                                            type="range"
                                            min="100"
                                            max="200"
                                            defaultValue="150"
                                            onChange={(e) => setStyleParams(prev => ({
                                                ...prev,
                                                edges_high: parseInt(e.target.value)
                                            }))}
                                            className="w-full"
                                        />
                                    </div>
                                </div>
                            )}
                            {selectedStyle === "Cartoon" && (
                                <div className="space-y-4">
                                    <div>
                                        <label className="text-sm font-medium">Color Quantization</label>
                                        <input
                                            type="range"
                                            min="2"
                                            max="16"
                                            defaultValue="8"
                                            onChange={(e) => setStyleParams(prev => ({
                                                ...prev,
                                                num_colors: parseInt(e.target.value)
                                            }))}
                                            className="w-full"
                                        />
                                    </div>
                                </div>
                            )}
                            {selectedStyle === "Oil Painting" && (
                                <div className="space-y-4">
                                    <div>
                                        <label className="text-sm font-medium">Brush Radius</label>
                                        <input
                                            type="range"
                                            min="1"
                                            max="8"
                                            defaultValue="4"
                                            onChange={(e) => setStyleParams(prev => ({
                                                ...prev,
                                                radius: parseInt(e.target.value)
                                            }))}
                                            className="w-full"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-sm font-medium">Color Levels</label>
                                        <input
                                            type="range"
                                            min="2"
                                            max="16"
                                            defaultValue="8"
                                            onChange={(e) => setStyleParams(prev => ({
                                                ...prev,
                                                levels: parseInt(e.target.value)
                                            }))}
                                            className="w-full"
                                        />
                                    </div>
                                </div>
                            )}
                        </div>
                        {error && (
                            <div className="bg-red-50 text-red-500 p-3 rounded">
                                {error}
                            </div>
                        )}

                        {/* Action Buttons */}
                        <div className="space-y-2">
                            <button
                                onClick={handleStyleChange}
                                disabled={isLoading || !currentImage}
                                className="w-full px-4 py-2 bg-[#abf134] text-black rounded hover:bg-[#9ed830] disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed"
                            >
                                {isLoading ? 'Processing...' : 'Apply Style'}
                            </button>
                            
                            {processedImage && (
                                <button
                                    onClick={() => {
                                        const link = document.createElement('a');
                                        link.href = processedImage;
                                        link.download = `styled-${Date.now()}.png`;
                                        link.click();
                                    }}
                                    className="w-full px-4 py-2 bg-white border border-gray-200 rounded hover:bg-gray-50 flex items-center justify-center gap-2"
                                >
                                    <Download className="w-4 h-4" />
                                    Download Result
                                </button>
                            )}
                        </div>

                        {/* Information Section */}
                        <div className="mt-6 p-4 bg-gray-50 rounded-lg">
                            <h3 className="font-medium mb-2">About Art Styles</h3>
                            <p className="text-sm text-gray-600">
                                Choose from various artistic styles to transform your image. 
                                Each style offers unique characteristics:
                            </p>
                            <ul className="mt-2 text-sm text-gray-600 space-y-1">
                                <li>• Line Art - Clean line drawings</li>
                                <li>• Cartoon - Simplified, bold styles</li>
                                <li>• Comic - Comic book aesthetic</li>
                                <li>• Watercolor - Soft, painterly effect</li>
                                <li>• Oil Painting - Rich, textured look</li>
                                <li>• Vintage - Retro, aged appearance</li>
                                <li>• Detailed Sketch - Pencil drawing style</li>
                                <li>• Neon - Vibrant, glowing edges</li>
                            </ul>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ArtEditor;