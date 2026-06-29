import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { PhotoUploadZone } from "./PhotoUploadZone";

// Mock FileReader to easily test file processing
const originalFileReader = global.FileReader;

beforeEach(() => {
  vi.restoreAllMocks();
  // Simple Mock of FileReader
  class MockFileReader {
    onloadend: (() => void) | null = null;
    result: string = "data:image/png;base64,mockBase64";
    readAsDataURL(file: File) {
      setTimeout(() => {
        if (this.onloadend) {
          this.onloadend();
        }
      }, 10);
    }
  }
  global.FileReader = MockFileReader as any;
});

describe("PhotoUploadZone Component", () => {
  it("renders empty drag & drop zone initially", () => {
    const onImagesSelected = vi.fn();
    const onImageRemoved = vi.fn();

    render(
      <PhotoUploadZone
        selectedImages={[]}
        onImagesSelected={onImagesSelected}
        onImageRemoved={onImageRemoved}
      />
    );

    expect(screen.getByText(/Select or Drag & Drop Multiple Photos/i)).toBeInTheDocument();
    expect(screen.getByText(/Supports multiple JPEGs, PNGs up to 10MB each/i)).toBeInTheDocument();
  });

  it("handles file selection via change event", async () => {
    const onImagesSelected = vi.fn();
    const onImageRemoved = vi.fn();

    render(
      <PhotoUploadZone
        selectedImages={[]}
        onImagesSelected={onImagesSelected}
        onImageRemoved={onImageRemoved}
      />
    );

    const input = document.getElementById("photo-upload-input") as HTMLInputElement;
    expect(input).toBeInTheDocument();

    const file = new File(["dummy content"], "test.png", { type: "image/png" });

    // Mock alert to prevent window.alert error
    const spyAlert = vi.spyOn(window, "alert").mockImplementation(() => {});

    // Simulate file input change
    fireEvent.change(input, {
      target: { files: [file] },
    });

    await waitFor(() => {
      expect(onImagesSelected).toHaveBeenCalledWith([
        { base64: "data:image/png;base64,mockBase64", file },
      ]);
    });
  });

  it("displays uploaded images grid and handles removal", () => {
    const onImagesSelected = vi.fn();
    const onImageRemoved = vi.fn();
    const mockImages = ["https://example.com/image1.jpg", "https://example.com/image2.jpg"];

    render(
      <PhotoUploadZone
        selectedImages={mockImages}
        onImagesSelected={onImagesSelected}
        onImageRemoved={onImageRemoved}
      />
    );

    // Verify images are displayed
    const renderedImages = screen.getAllByRole("img");
    expect(renderedImages).toHaveLength(2);
    expect(renderedImages[0]).toHaveAttribute("src", mockImages[0]);
    expect(renderedImages[1]).toHaveAttribute("src", mockImages[1]);

    // Click remove button on first image
    const removeButtons = screen.getAllByTitle("Remove Photo");
    expect(removeButtons).toHaveLength(2);
    fireEvent.click(removeButtons[0]);

    expect(onImageRemoved).toHaveBeenCalledWith(0);
  });

  it("displays AI analyzing state when analyzing prop is true", () => {
    const onImagesSelected = vi.fn();
    const onImageRemoved = vi.fn();
    const mockImages = ["https://example.com/image1.jpg"];

    render(
      <PhotoUploadZone
        selectedImages={mockImages}
        onImagesSelected={onImagesSelected}
        onImageRemoved={onImageRemoved}
        analyzing={true}
      />
    );

    expect(screen.getByText(/AI Analyzing Photos/i)).toBeInTheDocument();
  });
});
